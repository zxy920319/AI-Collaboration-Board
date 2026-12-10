import type {FastifyInstance} from 'fastify';
import {agentActor} from './agents.ts';
import {checkAuthority} from './authority-check.ts';
import {match,CommandError,reject} from './commands.ts';
export type StartupStatus={id:string;available:boolean;enabled:boolean;managed:boolean;reason:string|null;etag:string};
export type StartupOptions={getStatus:()=>StartupStatus;setEnabled:(enabled:boolean,etag?:string)=>StartupStatus};
export function registerLocalStartup(app:FastifyInstance,options?:StartupOptions){
 const current=()=>options?.getStatus()??{id:'startup',available:false,enabled:false,managed:false,reason:'INSTALLATION_REQUIRED',etag:'"startup-unavailable"'};
 app.get('/local/startup',async(request,reply)=>{if(agentActor(request))return reject(reply,403,'FORBIDDEN');try{return {data:current(),meta:{request_id:request.id}};}catch{return reject(reply,503,'STARTUP_UNAVAILABLE');}});
 app.post<{Body:{enabled:boolean}}>('/local/startup',{schema:{body:{type:'object',additionalProperties:false,required:['enabled'],properties:{enabled:{type:'boolean'}}}}},async(request,reply)=>{
  if(agentActor(request))return reject(reply,403,'FORBIDDEN');try{checkAuthority(request);const before=current();if(!options||!before.available)return reject(reply,409,'CAPABILITY_UNAVAILABLE');if(before.enabled===request.body.enabled)return {data:before,meta:{request_id:request.id}};match(request,before.etag);const data=options.setEnabled(request.body.enabled,before.etag);checkAuthority(request);return {data,meta:{request_id:request.id}};}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);const code=error instanceof Error&&['VERSION_MISMATCH','STARTUP_CONFIGURATION_MODIFIED','STARTUP_UNAVAILABLE'].includes(error.message)?error.message:'STARTUP_UNAVAILABLE';return reject(reply,code==='VERSION_MISMATCH'?412:409,code);}
 });
}
