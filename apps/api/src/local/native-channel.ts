import {randomUUID} from 'node:crypto';
import type {Store} from './store.ts';
import type {NativeBridge,NativeBridgeInput} from './native-browser.ts';
export function nativeChannel(store:Store){
 const pending=new Map<string,{resolve:(value:unknown)=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
 const bridge:NativeBridge=input=>new Promise((resolve,reject)=>{if(!process.connected){reject(Error('NATIVE_BRIDGE_UNAVAILABLE'));return;}const id=randomUUID(),timer=setTimeout(()=>{pending.delete(id);reject(Error('NATIVE_ACTION_PENDING'));},300000);pending.set(id,{resolve,reject,timer});process.send?.({channel:'acb-native',id,input});});
 const onMessage=(message:any)=>{if(!message||typeof message.id!=='string')return;if(message.channel==='acb-native'){const found=pending.get(message.id);if(!found)return;clearTimeout(found.timer);pending.delete(message.id);message.error?found.reject(Error(/^[A-Z_]{1,80}$/.test(message.error)?message.error:'NATIVE_ACTION_UNAVAILABLE')):found.resolve(message.data);}
  if(message.channel==='acb-control'){try{let data:unknown;if(message.action==='status')data={active_executions:Number(store.db.prepare("SELECT count(*) n FROM executions WHERE state='active'").get()!.n)};else if(message.action==='authorize'){const s=typeof message.owner_session_hash==='string'?store.db.prepare('SELECT * FROM owner_sessions WHERE token_hash=?').get(message.owner_session_hash):null;const now=Date.now();if(!s||s.revoked||Number(s.created_at)+30*86400000<=now||Number(s.last_seen_at)+7*86400000<=now)throw Error('DRAFT_SESSION_EXPIRED');data={accepted:true};}else throw Error('INVALID_NATIVE_ACTION');process.send?.({channel:'acb-control',id:message.id,data});}catch(error){process.send?.({channel:'acb-control',id:message.id,error:error instanceof Error?error.message:'NATIVE_ACTION_UNAVAILABLE'});}}
 };
 process.on('message',onMessage);return {bridge,close(){process.removeListener('message',onMessage);for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('NATIVE_BRIDGE_UNAVAILABLE'));}pending.clear();}};
}
