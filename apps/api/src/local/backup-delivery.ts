import type {DatabaseSync} from 'node:sqlite';
import {contentHash} from './canonical.ts';
import {projectEffectDelivery,validateEffectDelivery} from './export-delivery.ts';
type Row=Record<string,any>;
const invalid=()=>{throw Error('BACKUP_DELIVERY_INVALID');};
export function physicalEffect(row:Row){const r=JSON.parse(String(row.record));if(r.id!==row.id||r.session_id!==row.session_id||r.status!==row.status||r.kind!==row.kind||contentHash(r.payload)!==row.input_hash)invalid();const kind=String(row.kind).startsWith('reply:')?'reply':row.kind;return {id:row.id,session_id:row.session_id,kind,status:row.status,request_id:r.request_id,actor_id:r.actor_id,idempotency_key:row.key,input_sha256:row.input_hash,created_at:r.created_at,updated_at:r.updated_at,error_code:r.error_code,error_status:r.error_status,reply_request_id:kind==='reply'?String(row.kind).slice(6):null,payload:r.payload,response:r.response};}
/** Validate original native facts and already historical facts without making either operational. */
export function validateBackupDeliveries(db:DatabaseSync){
 const has=(name:string)=>!!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name);if(!has('provider_effects'))return;
 for(const table of ['provider_effects','recovery_history'].filter(has))if(Number(db.prepare('SELECT count(*) n FROM '+table).get()!.n)>100000||db.prepare('SELECT 1 FROM '+table+' WHERE length(record)>2097152 LIMIT 1').get())throw Error('BACKUP_HISTORY_LIMIT');
 function origin(e:Row){return e.kind==='reply'?db.prepare('SELECT ticket_id,assignment_epoch,snapshot_id FROM conversation_turns WHERE session_id=? AND turn_id=?').get(e.session_id,e.payload.expected_turn_id)??null:null;}
 function check(e:Row,d:Row|null){
  if(contentHash(e.payload)!==e.input_sha256||e.status==='accepted'&&!e.response)invalid();if(e.response&&['send','reply'].includes(e.kind)&&(e.kind==='send'?e.response.status!==e.status:e.status!=='accepted'&&e.response.status==='accepted'))invalid();
  if(e.kind!=='send'&&e.kind!=='reply'){if(d)invalid();return;}if(!d)invalid();try{validateEffectDelivery(e,d!,origin(e));}catch{invalid();}
  const session=db.prepare('SELECT project_id FROM collaboration_sessions WHERE id=?').get(e.session_id),ticket=db.prepare('SELECT project_id FROM tickets WHERE id=?').get(d!.ticket_id);if(!session||!ticket||session.project_id!==ticket.project_id)invalid();
  if(d!.snapshot_id!==null&&db.prepare('SELECT ticket_id FROM context_snapshots WHERE id=?').get(d!.snapshot_id)?.ticket_id!==d!.ticket_id)invalid();if(d!.decision_id!==null&&db.prepare('SELECT ticket_id FROM decisions WHERE id=?').get(d!.decision_id)?.ticket_id!==d!.ticket_id)invalid();
 }
 for(const row of db.prepare('SELECT * FROM provider_effects ORDER BY rowid').iterate()){const e=physicalEffect(row),r=JSON.parse(String(row.record));check(e,projectEffectDelivery(e,origin(e),r.receipt?.turnId??null));}
 if(!has('recovery_history'))return;
 const deliveries=new Map<string,string>();let metadata=0;
 for(const row of db.prepare("SELECT item_key,json_extract(record,'$.id') id,length(record) size FROM recovery_history WHERE collection='deliveries'").iterate()){if(typeof row.id!=='string'||row.id.length>36||deliveries.has(row.id)||Number(row.size)>2*1024*1024||++metadata>100000)invalid();deliveries.set(String(row.id),String(row.item_key));}
 for(const row of db.prepare("SELECT record,length(record) size FROM recovery_history WHERE collection='provider_effects' ORDER BY rowid").iterate()){if(Number(row.size)>2*1024*1024)invalid();const e=JSON.parse(String(row.record)),key=deliveries.get(e.id),d=key?JSON.parse(String(db.prepare("SELECT record FROM recovery_history WHERE collection='deliveries' AND item_key=?").get(key)!.record)):null;check(e,d);if(d)deliveries.delete(e.id);}
 if(deliveries.size)invalid();
}
