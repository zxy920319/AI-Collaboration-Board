import {randomUUID} from 'node:crypto';
import type {Readable,Writable} from 'node:stream';
export type RpcId=string|number;
export type ProviderRequest={connectionId:string;id:RpcId;method:string;params:Record<string,unknown>};
export type ProviderNotification={method:string;params:Record<string,unknown>};
type Child={stdin:Writable;stdout:Readable;stderr:Readable;on:(event:string,listener:(...args:any[])=>void)=>unknown;kill:()=>unknown};
type Options={onRequest:(request:ProviderRequest)=>void;onNotification:(notification:ProviderNotification)=>void;onDisconnect:(code:string)=>void;timeoutMs?:number;maxFrameBytes?:number};
const supportedRequests=new Set(['item/commandExecution/requestApproval','item/fileChange/requestApproval','item/tool/requestUserInput']);
const key=(id:RpcId)=>typeof id+':'+id;
const object=(value:unknown):value is Record<string,any>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const validId=(id:unknown):id is RpcId=>typeof id==='string'&&id.length<=200||typeof id==='number'&&Number.isSafeInteger(id);
/** Private native pipe only. This module has no HTTP request or credential interface. */
export function createCodexTransport(child:Child,options:Options){
 const connectionId=randomUUID(),pending=new Map<string,{resolve:(value:any)=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>}>(),requests=new Map<string,ProviderRequest>();let sequence=0,closed=false,buffer=Buffer.alloc(0);const limit=options.maxFrameBytes??8*1024*1024;
 function disconnect(code:string){if(closed)return;closed=true;buffer=Buffer.alloc(0);requests.clear();for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error(code));}pending.clear();child.stdin.end();options.onDisconnect(code);}
 function send(value:unknown){if(closed)throw new Error('PROVIDER_DISCONNECTED');child.stdin.write(JSON.stringify(value)+'\n');}
 function receive(value:unknown){if(!object(value))throw Error('INVALID_PROVIDER_MESSAGE');if(typeof value.method==='string'){
  if(value.method.length>200||value.params!==undefined&&!object(value.params))throw Error('INVALID_PROVIDER_MESSAGE');
  if(Object.hasOwn(value,'id')){if(!validId(value.id))throw Error('INVALID_PROVIDER_MESSAGE');if(!supportedRequests.has(value.method)){send({id:value.id,error:{code:-32601,message:'Unsupported provider request'}});return;}const id=key(value.id);if(requests.has(id))throw Error('INVALID_PROVIDER_MESSAGE');const request={connectionId,id:value.id,method:value.method,params:value.params??{}};requests.set(id,request);options.onRequest(request);
  }else options.onNotification({method:value.method,params:value.params??{}});return;
 }
 if(!validId(value.id)||Object.hasOwn(value,'result')===Object.hasOwn(value,'error'))throw Error('INVALID_PROVIDER_MESSAGE');const id=key(value.id),p=pending.get(id);if(!p)return;pending.delete(id);clearTimeout(p.timer);if(Object.hasOwn(value,'error'))p.reject(Object.assign(new Error('PROVIDER_RPC_ERROR'),{providerCode:Number.isSafeInteger(value.error?.code)?value.error.code:null}));else p.resolve(value.result);
 }
 child.stdout.on('data',(chunk:Buffer)=>{if(closed)return;try{buffer=Buffer.concat([buffer,chunk]);let index;while((index=buffer.indexOf(10))>=0){if(index>limit)throw Error();const line=buffer.subarray(0,index);buffer=buffer.subarray(index+1);if(line.length)receive(JSON.parse(line.toString('utf8')));if(closed)return;}if(buffer.length>limit)throw Error();}catch{disconnect('INVALID_PROVIDER_MESSAGE');}});
 child.stderr.on('data',()=>{});child.stdout.on('end',()=>disconnect('PROVIDER_DISCONNECTED'));child.stdin.on('error',()=>disconnect('PROVIDER_DISCONNECTED'));child.stdout.on('error',()=>disconnect('PROVIDER_DISCONNECTED'));child.on('error',()=>disconnect('PROVIDER_DISCONNECTED'));child.on('exit',()=>disconnect('PROVIDER_DISCONNECTED'));
 return {connectionId,get connected(){return !closed;},call(method:string,params?:object):Promise<any>{if(closed)return Promise.reject(new Error('PROVIDER_DISCONNECTED'));const id=++sequence;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(key(id));reject(new Error('PROVIDER_RESPONSE_UNKNOWN'));},options.timeoutMs??30000);pending.set(key(id),{resolve,reject,timer});try{send({id,method,params});}catch{pending.delete(key(id));clearTimeout(timer);reject(new Error('PROVIDER_DISCONNECTED'));}});},expireRequest(threadId:string,id:RpcId){const request=requests.get(key(id));if(request?.params.threadId===threadId)requests.delete(key(id));},expireTurn(threadId:string,turnId:string){for(const [id,request] of requests)if(request.params.threadId===threadId&&request.params.turnId===turnId)requests.delete(id);},notify(method:string,params:object={}){send({method,params});},reply(request:ProviderRequest,result:object){if(closed||request.connectionId!==connectionId||requests.get(key(request.id))!==request)throw new Error('STALE_PROVIDER_REQUEST');send({id:request.id,result});requests.delete(key(request.id));},close(){disconnect('PROVIDER_DISCONNECTED');}};
}
export type CodexTransport=ReturnType<typeof createCodexTransport>;
