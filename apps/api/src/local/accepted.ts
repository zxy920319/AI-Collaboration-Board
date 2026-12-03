import type {Store} from './store.ts';
import {contentHash} from './canonical.ts';
import {CommandError} from './commands.ts';
export function acceptedResult(store:Store,ticketId:string){
 const row=store.db.prepare('SELECT record,current_completion_id,current_closure_id FROM tickets WHERE id=?').get(ticketId);if(!row)throw new CommandError(404,'NOT_FOUND');const card=JSON.parse(String(row.record));if(card.state!=='done'||card.archived)throw new CommandError(409,'DEPENDENCY_NOT_DONE');
 if(store.db.prepare('SELECT id FROM tickets WHERE parent_ticket_id=? LIMIT 1').get(ticketId)&&!card.closure_valid)throw new CommandError(409,'DEPENDENCY_NOT_DONE');
 const closure=row.current_closure_id!==null&&card.closure_valid,kind=closure?'closure':'completion',id=closure?row.current_closure_id:row.current_completion_id;if(!id)throw new CommandError(409,'CAPABILITY_UNAVAILABLE');const result=store.db.prepare(`SELECT record,sha256 FROM ${closure?'parent_closures':'completions'} WHERE id=? AND ticket_id=?`).get(String(id),ticketId);if(!result)throw new CommandError(409,'CAPABILITY_UNAVAILABLE');const record=JSON.parse(String(result.record));if(contentHash(record)!==result.sha256)throw new CommandError(409,'CHECKSUM_MISMATCH');return {kind,id:String(id),record,snapshot_id:String(record.snapshot_id),summary:String(record.summary),result_commit:kind==='completion'?record.result.result_commit as string|undefined:undefined};
}
