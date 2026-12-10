import type {Store} from './store.ts';
import {contentHash} from './canonical.ts';
import {withRestoreActivitySuppressed} from './mutation-audit.ts';
import {projectEffectDelivery} from './export-delivery.ts';

type Row=Record<string,any>;
const increment=(n:number)=>{if(!Number.isSafeInteger(n)||n<0||n>=Number.MAX_SAFE_INTEGER)throw Error('BACKUP_VERSION_INVALID');return n+1;};
const nextTag=(tag:string)=>tag.replace(/-v(\d+)"$/,(_,v)=>'-v'+increment(Number(v))+'"');
/** Only called on a verified private clone. Historical originals are never rewritten. */
export function inactivateBackup(store:Store){
 const {db}=store,at=new Date().toISOString();let stopped=0,sessions=0;
 const history=(collection:string,record:Row)=>db.prepare('INSERT OR IGNORE INTO recovery_history VALUES(?,?,?)').run(collection,contentHash(record),JSON.stringify(record));
 db.exec('BEGIN IMMEDIATE');
 try{withRestoreActivitySuppressed(db,()=>{
  for(const row of db.prepare('SELECT * FROM managed_bindings ORDER BY rowid').iterate()){const {connection_id:_,...record}=row;history('binding_history',record);}
  for(const row of db.prepare('SELECT session_id,complete,observed_at FROM conversation_history_sync ORDER BY rowid').iterate())history('history_observations',{...row,complete:!!row.complete});
  for(const row of db.prepare('SELECT * FROM tool_sync_grants ORDER BY rowid').iterate()){const {revoked,entry_ids,...record}=row;history('tool_sync_authorizations',{...record,entry_ids:JSON.parse(String(entry_ids)),original_revoked:!!revoked,historical_only:true});}
  for(const row of db.prepare('SELECT * FROM provider_effects ORDER BY rowid').iterate()){
   const r=JSON.parse(String(row.record));if(contentHash(r.payload)!==row.input_hash)throw Error('BACKUP_CHECKSUM_MISMATCH');const kind=String(row.kind).startsWith('reply:')?'reply':row.kind;
   const value:Row={id:row.id,session_id:row.session_id,kind,status:row.status,request_id:r.request_id,actor_id:r.actor_id,idempotency_key:row.key,input_sha256:row.input_hash,created_at:r.created_at,updated_at:r.updated_at,error_code:r.error_code,error_status:r.error_status,reply_request_id:kind==='reply'?String(row.kind).slice(6):null,payload:r.payload,response:r.response};
   const origin=kind==='reply'?db.prepare('SELECT ticket_id,assignment_epoch,snapshot_id FROM conversation_turns WHERE session_id=? AND turn_id=?').get(String(row.session_id),String(r.payload.expected_turn_id))??null:null,delivery=projectEffectDelivery(value,origin,r.receipt?.turnId??null);
   for(const [collection,record]of [['provider_effects',value],['deliveries',delivery]] as const)if(record){if(['saved','sending','unknown'].includes(record.status)){record.status='unknown';if(collection==='deliveries')record.retry_policy='reconcile_first';if(record.response&&['saved','sending','unknown'].includes(record.response.status))record.response={...record.response,status:'unknown',retry_policy:'reconcile_first'};}history(collection,record);}
  }
  const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
  for(const row of db.prepare('SELECT scope,key,input_hash,response FROM idempotency ORDER BY rowid').iterate()){
   const parts=String(row.scope).split(':'),methodAt=parts.findIndex(p=>p==='POST'||p==='PATCH'||p==='DELETE');if(methodAt<2)throw Error('BACKUP_IDEMPOTENCY_INVALID');const route=parts.slice(methodAt+1).join(':');if(/\/(?:tokens|credentials|session-credentials|auth|local)(?:\/|$)/.test(route))continue;const response=JSON.parse(String(row.response)),id=response.id??response.ticket?.id;
   history('idempotency_history',{principal_id:parts[1],session_id:methodAt===3?parts[2]:null,source_workspace_id:parts[0],method:parts[methodAt],route,key:row.key,body_sha256:row.input_hash,response_status:null,resource_kind:route.split('/')[1]??'local',resource_id:typeof id==='string'&&uuid.test(id)?id:null,created_at:typeof response.created_at==='string'?response.created_at:null});
  }
  const interrupted=new Set<string>();
  for(const row of db.prepare("SELECT id,ticket_id,record FROM executions WHERE state='active' ORDER BY rowid").iterate()){const r=JSON.parse(String(row.record));r.state='stopped';r.ended_at=at;r.etag=nextTag(r.etag);db.prepare("UPDATE executions SET state='stopped',record=? WHERE id=?").run(JSON.stringify(r),String(row.id));interrupted.add(String(row.ticket_id));stopped++;}
  for(const row of db.prepare('SELECT id,project_id,record FROM tickets ORDER BY rowid').iterate()){
   const r=JSON.parse(String(row.record));if(!['done','cancelled'].includes(r.state)){r.assignee=null;r.session_id=null;r.assignment_epoch=increment(r.assignment_epoch);r.row_version=increment(r.row_version);r.etag=`"ticket-${r.id}-v${r.row_version}"`;if(r.state==='in_progress'||interrupted.has(r.id)){r.state='blocked';r.board_column='todo';r.attention={kind:'missing_resource',summary:'Restored execution stopped. Review context and assign again before continuing.'};db.prepare('INSERT INTO hierarchy_events(project_id,object_id,action,actor_id,created_at,payload) VALUES(?,?,?,?,?,?)').run(String(row.project_id),r.id,'ticket.transitioned',store.identity.owner_id,at,JSON.stringify({action:'block_before_start',reason:'Physical recovery stopped execution; review context and assign again.',unblock_condition:'Confirm local context and reassign before starting',assignment_epoch:r.assignment_epoch,source_etag:null}));}}
   db.prepare('UPDATE tickets SET active_execution_id=NULL,record=? WHERE id=?').run(JSON.stringify(r),String(row.id));
  }
  for(const row of db.prepare('SELECT id,record FROM collaboration_sessions ORDER BY rowid').iterate()){const r=JSON.parse(String(row.record));Object.assign(r,{etag:nextTag(r.etag),binding_mode:'unbound',directory_grant_id:null,runtime:'unknown',expected_turn_id:null,writer_state:'none',active:false,provider_auth:'unknown',capabilities:{...r.capabilities,turn_start:false,turn_steer:false,provider_reply:false,resume:false,open_original:false,unavailable_reason:'IMPORTED_THREAD_READ_ONLY'}});db.prepare('UPDATE collaboration_sessions SET active=0,record=? WHERE id=?').run(JSON.stringify(r),String(row.id));sessions++;}
  for(const row of db.prepare('SELECT id,state,record FROM provider_requests ORDER BY rowid').iterate()){const r=JSON.parse(String(row.record)),state=row.state==='pending'?'expired':String(row.state);Object.assign(r,{state,can_approve:false,approval_unavailable_reason:'IMPORTED_THREAD_READ_ONLY'});delete r.connection_id;delete r.reject_decision;db.prepare("UPDATE provider_requests SET state=?,connection_id='',provider_key=?,record=? WHERE id=?").run(state,'historical:'+row.id,JSON.stringify(r),String(row.id));}
  db.exec('UPDATE agents SET disabled=1,historical_only=1,row_version=row_version+1; UPDATE projects SET directory_grant_id=NULL,row_version=row_version+1; UPDATE conversation_messages SET native_connection_id=\'\';');
  for(const row of db.prepare('SELECT id,record FROM project_references ORDER BY rowid').iterate()){const r=JSON.parse(String(row.record));if(r.local_source){r.availability='unavailable';r.checked_at=null;r.source_byte_length=null;r.source_modified_at=null;db.prepare('UPDATE project_references SET record=? WHERE id=?').run(JSON.stringify(r),String(row.id));}}
  db.exec('DELETE FROM native_tool_thread_roots');
  // The clone's exact immutable guard is restored in the same transaction, before validation/publication.
  for(const row of db.prepare('SELECT id,row_version,record FROM native_tool_sync_intents').all()){
   const r=JSON.parse(String(row.record));r.state='inactive';r.version=increment(Number(row.row_version));r.etag=`"native-tool-sync-${r.id}-v${r.version}"`;r.updated_at=at;r.error_code='IMPORTED_THREAD_READ_ONLY';
   db.prepare("UPDATE native_tool_sync_intents SET state='inactive',row_version=?,updated_at=?,record=? WHERE id=?").run(r.version,at,JSON.stringify(r),String(row.id));
  }
  const guard=String(db.prepare("SELECT sql FROM sqlite_schema WHERE name='managed_bindings_no_delete'").get()!.sql);db.exec('DROP TRIGGER managed_bindings_no_delete; DELETE FROM managed_bindings;');db.exec(guard);
  for(const table of ['merge_leases','workspace_claims','managed_threads','provider_effects','conversation_history_sync','session_credentials','token_grants','local_agent_connections','agent_tokens','tool_sync_grants','owner_sessions','directory_grants','idempotency','activity_cursors','conversation_cursors','hierarchy_cursors','project_cursors'])db.exec('DELETE FROM '+table);
  if(db.prepare('PRAGMA foreign_key_check').get())throw Error('BACKUP_DATABASE_INVALID');
 });db.exec('COMMIT');return {runtime:'inactive' as const,sessions_unbound:sessions,executions_stopped:stopped,requires_reauthentication:true as const,drafts_auto_replayed:false as const};
 }catch(error){db.exec('ROLLBACK');throw error;}
}
