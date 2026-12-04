import type {Store} from './store.ts';
import type {ExportPayload} from './export-read.ts';
import {contentHash} from './canonical.ts';
import {CommandError} from './commands.ts';
type Selection={projectIds:Set<string>;sessionIds:Set<string>;agentIds:Set<string>;projectOnly:boolean};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
/** Historical projections never return native receipts or insert operational replay rows. */
export function readExportHistory(store:Store,payload:ExportPayload,selection:Selection,add:(collection:string,value:any)=>any){
 const {db,identity}=store,{projectIds,sessionIds,agentIds,projectOnly}=selection,sessions=JSON.stringify([...sessionIds]);
 const ids=new Set<string>([...projectIds,...sessionIds,...agentIds]);for(const rows of Object.values(payload))for(const row of rows)if(typeof row.id==='string')ids.add(row.id);
 for(const row of db.prepare('SELECT collection,record FROM recovery_history ORDER BY collection,item_key').iterate()){
  const collection=String(row.collection),record=JSON.parse(String(row.record));
  const included=collection==='tool_sync_authorizations'?projectIds.has(record.project_id):collection==='idempotency_history'?!projectOnly||record.route.split('/').some((id:string)=>ids.has(id))||ids.has(record.resource_id):sessionIds.has(record.session_id);
  if(included){add(collection,record);if(record.id)ids.add(record.id);}
 }
 for(const row of db.prepare('SELECT id,session_id,kind,status,key,input_hash,record FROM provider_effects WHERE session_id IN (SELECT value FROM json_each(?)) ORDER BY id').iterate(sessions)){
  const r=JSON.parse(String(row.record));if(contentHash(r.payload)!==row.input_hash)throw new CommandError(422,'CHECKSUM_MISMATCH');
  const kind=String(row.kind).startsWith('reply:')?'reply':row.kind,value={id:row.id,session_id:row.session_id,kind,status:row.status,request_id:r.request_id,actor_id:r.actor_id,idempotency_key:row.key,input_sha256:row.input_hash,created_at:r.created_at,updated_at:r.updated_at,error_code:r.error_code,error_status:r.error_status,reply_request_id:kind==='reply'?String(row.kind).slice('reply:'.length):null,payload:r.payload,response:r.response};
  add('provider_effects',value);ids.add(String(row.id));
  if(kind==='send'||kind==='reply'){
   if(r.response)add('deliveries',r.response);
   else{
    const reply=kind==='reply',origin=reply?payload.turn_bindings!.find(t=>t.session_id===row.session_id&&t.turn_id===r.payload.expected_turn_id):null;if(reply&&!origin)throw new CommandError(422,'CHECKSUM_MISMATCH');
    add('deliveries',{id:row.id,etag:`"delivery-${row.id}-v1"`,session_id:row.session_id,ticket_id:origin?.ticket_id??r.payload.ticket_id,decision_id:r.payload.decision_id??null,mode:reply?'provider_reply':r.payload.mode,status:row.status,thread_id:r.payload.expected_thread_id,turn_id:reply?r.payload.expected_turn_id:null,provider_request_id:reply?r.payload.provider_request_id:null,failure_code:r.error_code,retry_policy:row.status==='unknown'||row.status==='sending'?'reconcile_first':row.status==='failed'?'explicit_retry':'none',created_at:r.created_at,updated_at:r.updated_at,text:reply?'':r.payload.text,snapshot_id:origin?.snapshot_id??r.payload.snapshot_id,expected_turn_id:r.payload.expected_turn_id,expected_assignment_epoch:origin?.assignment_epoch??r.payload.expected_assignment_epoch,command_sha256:row.input_hash,idempotency_key:row.key,provider_reply:reply?r.payload:null});
   }
  }
 }
 for(const row of db.prepare('SELECT sequence,object_id,actor_id,action,created_at,payload FROM identity_events ORDER BY sequence').iterate()){
  const detail=JSON.parse(String(row.payload));if(projectOnly&&!ids.has(String(row.object_id))&&!agentIds.has(detail.agent_id)&&!projectIds.has(detail.project_id)&&!sessionIds.has(detail.session_id)&&!detail.project_ids?.some((id:string)=>projectIds.has(id)))continue;
  if(projectOnly&&Array.isArray(detail.project_ids))detail.project_ids=detail.project_ids.filter((id:string)=>projectIds.has(id));add('identity_events',{...row,payload:detail});
 }
 for(const row of db.prepare("SELECT scope,key,input_hash,json_extract(response,'$.id') resource_id,json_extract(response,'$.ticket.id') ticket_id,json_extract(response,'$.created_at') created_at FROM idempotency WHERE scope LIKE ? ORDER BY scope,key").iterate(identity.workspace_id+':%')){
  const parts=String(row.scope).split(':'),methodAt=parts.findIndex(p=>p==='POST'||p==='PATCH');if(methodAt<2)throw new CommandError(422,'CHECKSUM_MISMATCH');const route=parts.slice(methodAt+1).join(':');
  if(/\/(?:tokens|credentials|session-credentials|auth|local)(?:\/|$)/.test(route))continue;
  const resource=typeof row.resource_id==='string'&&uuid.test(row.resource_id)?row.resource_id:typeof row.ticket_id==='string'&&uuid.test(row.ticket_id)?row.ticket_id:null;
  if(projectOnly&&!route.split('/').some(id=>ids.has(id))&&!(resource&&ids.has(resource)))continue;
  add('idempotency_history',{principal_id:parts[1],session_id:methodAt===3?parts[2]:null,source_workspace_id:parts[0],method:parts[methodAt],route,key:row.key,body_sha256:row.input_hash,response_status:null,resource_kind:route.split('/')[1]??'local',resource_id:resource,created_at:typeof row.created_at==='string'?row.created_at:null});
 }
 const artifacts=new Set<string>();for(const list of [...payload.completions!.map(c=>c.result.artifact_refs),...payload.progress!.map(p=>p.evidence)])for(const artifact of list){const hash=contentHash(artifact);if(!artifacts.has(hash)){artifacts.add(hash);add('artifacts',artifact);}}
 const executions=new Map(payload.executions!.map(e=>[e.id,e])),boundSessions=new Map(payload.sessions!.map(s=>[s.id,s]));
 for(const event of payload.hierarchy_events!){let assignee:any,sessionId:string|null=null;const p=event.payload;
  if(event.action==='execution.handed_off'){assignee=p.new_assignee;sessionId=p.new_session_id;}
  else if(event.action==='execution.stopped'&&p.clear_assignee)assignee=null;
  else if(event.action==='ticket.claimed'){const session=boundSessions.get(p.session_id);if(!session)throw new CommandError(422,'CHECKSUM_MISMATCH');assignee={kind:'agent',id:session.agent_id};sessionId=session.id;}
  else if(event.action==='execution.started'){const e=executions.get(p.execution_id);if(!e)throw new CommandError(422,'CHECKSUM_MISMATCH');const historical=db.prepare('SELECT record FROM historical_principals WHERE id=?').get(e.actor_id);assignee={kind:e.actor_id===identity.owner_id?'owner':historical?JSON.parse(String(historical.record)).kind:'agent',id:e.actor_id};sessionId=e.session_id;}
  else continue;
  const hash=contentHash({project_id:event.project_id,sequence:event.sequence}),id=hash.slice(0,8)+'-'+hash.slice(8,12)+'-8'+hash.slice(13,16)+'-a'+hash.slice(17,20)+'-'+hash.slice(20,32);
  add('assignment_history',{id,ticket_id:event.object_id,assignee,session_id:sessionId,assignment_epoch:p.assignment_epoch,reason:p.reason??'Source event: '+event.action,created_at:event.created_at});
 }
}
