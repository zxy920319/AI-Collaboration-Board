import type {Store} from './store.ts';
/** Read-only projection. This store is never consulted by native effect runners. */
export function historicalDelivery(store:Store,id:string){const row=store.db.prepare("SELECT record FROM recovery_history WHERE collection='deliveries' AND json_extract(record,'$.id')=?").get(id);return row?JSON.parse(String(row.record)):null;}
