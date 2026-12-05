import type {Store} from './store.ts';
/** Read-only projection. This store is never consulted by native effect runners. */
export function historicalDelivery(store:Store,id:string){const row=store.db.prepare("SELECT record FROM recovery_history WHERE collection='deliveries' AND json_extract(record,'$.id')=?").get(id);return row?JSON.parse(String(row.record)):null;}
/** Restored observations precede newly created operational attempts; each keeps source insertion order. */
export function decisionDeliveries(store:Store,ids:Iterable<string>){
 const selected=JSON.stringify([...ids]),result=new Map<string,{id:string;status:string}>();
 for(const row of store.db.prepare("SELECT json_extract(record,'$.decision_id') decision_id,json_extract(record,'$.id') id,json_extract(record,'$.status') status FROM recovery_history WHERE collection='deliveries' AND json_extract(record,'$.decision_id') IN (SELECT value FROM json_each(?)) ORDER BY rowid").iterate(selected))result.set(String(row.decision_id),{id:String(row.id),status:String(row.status)});
 for(const row of store.db.prepare("SELECT effect_decision_id decision_id,id,status FROM provider_effects WHERE kind='send' AND effect_decision_id IN (SELECT value FROM json_each(?)) ORDER BY rowid").iterate(selected))result.set(String(row.decision_id),{id:String(row.id),status:String(row.status)});
 return result;
}
