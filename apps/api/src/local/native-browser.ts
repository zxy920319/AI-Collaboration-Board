import type {FastifyInstance} from 'fastify';
import {checkAuthority} from './authority-check.ts';
import {reject} from './commands.ts';
export type NativeBridgeInput={name:string;args:unknown[];pageId:string;pageUrl:string;cookie:string;ownerSessionToken:string};
export type NativeBridge=(input:NativeBridgeInput)=>Promise<unknown>;
const names=['__acbBackup','__acbOpenRecoveredWorkspace','__acbExportFile','__acbClaimRecoveryDraft','__acbClaimBackgroundDraft','__acbClaimDecisionDraft','__acbReadDrafts','__acbPersistDraft','__acbClearDrafts','__acbOpenCodexLogin'];
export function registerNativeBrowser(app:FastifyInstance,bridge:NativeBridge|undefined,ownerToken:(request:any)=>string){
 app.get('/local/native/capabilities',async(request)=>({data:{enabled:!!bridge,names},meta:{request_id:request.id}}));
 const metadata=(request:any,name:string,args:unknown[],pageId:string,pageUrl:string)=>({name,args,pageId,pageUrl,cookie:request.headers.cookie??'',ownerSessionToken:ownerToken(request)});
 app.post<{Body:{name:string;args:unknown[];page_id:string;page_url:string}}>('/local/native',{schema:{body:{type:'object',additionalProperties:false,required:['name','args','page_id','page_url'],properties:{name:{enum:names},args:{type:'array',maxItems:6},page_id:{type:'string',format:'uuid'},page_url:{type:'string',minLength:1,maxLength:8000}}}}},async(request,reply)=>{
  if(!bridge)return reject(reply,503,'NATIVE_BRIDGE_UNAVAILABLE');try{const origin='http://'+request.headers.host;if(new URL(request.body.page_url).origin!==origin)return reject(reply,403,'INVALID_ORIGIN');const data=await bridge(metadata(request,request.body.name,request.body.args,request.body.page_id,request.body.page_url));checkAuthority(request);return {data,meta:{request_id:request.id}};}catch(error){const code=error instanceof Error&&/^[A-Z_]{1,80}$/.test(error.message)?error.message:'NATIVE_ACTION_UNAVAILABLE';return reject(reply,409,code);}
 });
 app.get<{Querystring:{page_id:string}}>('/local/native/events',{schema:{querystring:{type:'object',additionalProperties:false,required:['page_id'],properties:{page_id:{type:'string',format:'uuid'}}}}},async(request,reply)=>{
  if(!bridge)return reject(reply,503,'NATIVE_BRIDGE_UNAVAILABLE');const page=metadata(request,'__page_open',[request.id],request.query.page_id,'http://'+request.headers.host+'/');await bridge(page);reply.hijack();reply.raw.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive'});reply.raw.write(': connected\n\n');const timer=setInterval(()=>{try{checkAuthority(request);reply.raw.write(': alive\n\n');}catch{reply.raw.end();}},30000);timer.unref();reply.raw.once('close',()=>{clearInterval(timer);void bridge({...page,name:'__page_close'}).catch(()=>{});});
 });
}
