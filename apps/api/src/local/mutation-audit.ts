import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
export type MutationContext={request_id:string;actor_id:string;session_id:string|null;source:'owner'|'session';reason:string|null;operation:string};
const current=new AsyncLocalStorage<MutationContext>();
export const withMutationContext=<T>(context:MutationContext,run:()=>T)=>current.run(context,run);
export function registerMutationFunctions(db:DatabaseSync,clock:()=>number=Date.now){db.function('acb_audit_context',()=>JSON.stringify(current.getStore()??{}));db.function('acb_audit_time',()=>new Date(clock()).toISOString());db.function('acb_audit_uuid',()=>randomUUID());}
