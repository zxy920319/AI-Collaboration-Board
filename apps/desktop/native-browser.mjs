import {EventEmitter} from 'node:events';
import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import {registerWorkbenchBindings} from './workbench-bindings.mjs';
export async function attachNativeBrowser(runtime,{dataDirectory,openRecovery,chooseExportFile,chooseBackupFile,extraBindings={}}){
 const scope=new AsyncLocalStorage(),bindings=new Map(),pages=new Map(),presence=new Map(),pending=new Map(),events=new EventEmitter();
 const request=async(url,options={})=>{const current=scope.getStore();if(!current)throw Error('DRAFT_SESSION_EXPIRED');const response=await fetch(url,{headers:{cookie:current.cookie,origin:runtime.origin,...options.headers},redirect:'error'});return {status:()=>response.status,ok:()=>response.ok,headers:()=>Object.fromEntries(response.headers),json:()=>response.json(),body:async()=>Buffer.from(await response.arrayBuffer())};};
 const context={request:{get:request},cookies:async()=>[{name:'session',value:scope.getStore()?.ownerSessionToken}],exposeBinding:async(name,handler)=>bindings.set(name,handler),once:(name,handler)=>events.once(name,handler),close:async()=>{for(const page of pages.values()){page.closed=true;page.emit('close');}pages.clear();events.emit('close');}};
 await registerWorkbenchBindings(runtime,{context,dataDirectory,openRecovery,chooseExportFile,chooseBackupFile});for(const [name,handler]of Object.entries(extraBindings))bindings.set(name,handler);
 const control=(action,ownerSessionHash)=>new Promise((resolve,reject)=>{const id=randomUUID(),timer=setTimeout(()=>{pending.delete(id);reject(Error('NATIVE_BRIDGE_UNAVAILABLE'));},10000);pending.set(id,{resolve,reject,timer});runtime.child.send({channel:'acb-control',id,action,owner_session_hash:ownerSessionHash});});
 const onMessage=message=>{if(message?.channel==='acb-control'){const p=pending.get(message.id);if(p){clearTimeout(p.timer);pending.delete(message.id);message.error?p.reject(Error(message.error)):p.resolve(message.data);}return;}
  if(message?.channel!=='acb-native'||!message.input)return;const input=message.input,key=input.ownerSessionToken+':'+input.pageId;
  if(input.name==='__page_open'){const set=presence.get(key)??new Set();set.add(input.args[0]);presence.set(key,set);runtime.child.send({channel:'acb-native',id:message.id,data:{accepted:true}});return;}
  if(input.name==='__page_close'){const set=presence.get(key);set?.delete(input.args[0]);if(!set?.size){const page=pages.get(key);if(page){page.closed=true;page.emit('close');pages.delete(key);}presence.delete(key);}runtime.child.send({channel:'acb-native',id:message.id,data:{accepted:true}});return;}
  const handler=bindings.get(input.name);if(!handler){runtime.child.send({channel:'acb-native',id:message.id,error:'INVALID_NATIVE_ACTION'});return;}
  let page=pages.get(key);if(!page){page=new EventEmitter();page.closed=false;page.isClosed=()=>page.closed;pages.set(key,page);}const source={page,frame:{url:()=>input.pageUrl}};
  void scope.run(input,async()=>handler(source,...input.args)).then(data=>{if(runtime.child.connected)runtime.child.send({channel:'acb-native',id:message.id,data});},error=>{if(runtime.child.connected)runtime.child.send({channel:'acb-native',id:message.id,error:error instanceof Error&&/^[A-Z_]{1,80}$/.test(error.message)?error.message:'NATIVE_ACTION_UNAVAILABLE'});});
 };
 runtime.child.on('message',onMessage);return {...context,control,async close(){runtime.child.removeListener('message',onMessage);for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('NATIVE_BRIDGE_UNAVAILABLE'));}pending.clear();await context.close();}};
}
