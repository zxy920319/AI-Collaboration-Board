import {randomUUID,randomBytes} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {command,CommandError,match,reject} from './commands.ts';
import {agentActor} from './agents.ts';
export type CodexDetection={binary:string|null;version:string|null;auth:'authenticated'|'auth_required'|'unknown'};
export type CodexConnectionOptions={detect:()=>CodexDetection;saveAuthorization:(value:{agentId:string;credential:string})=>void|(()=>void);profileReady?:(agentId:string)=>boolean;installSkill:()=>void};
const scopes=['read','plan:write','claim','execution:start','execution:report','execution:complete'];
export function registerCodexConnection(app:FastifyInstance,store:Store,clock:()=>number,verifier:(secret:string)=>string,options?:CodexConnectionOptions){
 const {db}=store;
 function status(){const detected=options?.detect()??{binary:null,version:null,auth:'unknown'},row=db.prepare("SELECT c.*,t.revoked,t.expires_at,a.disabled FROM local_agent_connections c JOIN agent_tokens t ON t.id=c.token_id JOIN agents a ON a.id=c.agent_id WHERE c.provider='codex'").get();return {id:'codex',etag:'"codex-connection-v'+(row?.row_version??0)+'"',detected:!!detected.binary,version:detected.version,auth:detected.auth,authorized:!!row?.enabled&&!row.revoked&&!row.disabled&&Number(row.expires_at)>clock(),connected:!!row?.enabled&&!row.revoked&&!row.disabled&&Number(row.expires_at)>clock()&&(options?.profileReady?.(String(row.agent_id))??true),all_projects:true,agent_id:row?.agent_id??null,disabled:!!row?.disabled,needs_login:detected.auth==='auth_required'};}
 app.get('/local/codex-connection',async(request,reply)=>{if(agentActor(request))return reject(reply,403,'FORBIDDEN');return {data:status(),meta:{request_id:request.id}};});
 app.post<{Body:{confirm_all_projects:true}}>('/local/codex-connection',{schema:{body:{type:'object',additionalProperties:false,required:['confirm_all_projects'],properties:{confirm_all_projects:{const:true}}}}},async(request,reply)=>{const effects:{rollback?:()=>void}={};try{return command(store,request,reply,200,()=>{
  if(agentActor(request))throw new CommandError(403,'FORBIDDEN');match(request,status().etag);if(!options?.detect().binary)throw new CommandError(409,'CODEX_NOT_FOUND');
  const old=db.prepare("SELECT c.*,a.disabled FROM local_agent_connections c JOIN agents a ON a.id=c.agent_id WHERE c.provider='codex'").get();if(old?.disabled)throw new CommandError(403,'AGENT_DISABLED');if(status().connected)return status();
  const agentId=old?String(old.agent_id):randomUUID(),tokenId=randomUUID(),secret='acb_'+randomBytes(32).toString('hex');if(!old)db.prepare('INSERT INTO agents(id,workspace_id,name) VALUES (?,?,?)').run(agentId,store.identity.workspace_id,'Codex CLI');
  options.installSkill();const undo=options.saveAuthorization({agentId,credential:secret});if(typeof undo==='function')effects.rollback=undo;
  db.prepare('INSERT INTO agent_tokens(id,agent_id,verifier,prefix,expires_at) VALUES (?,?,?,?,?)').run(tokenId,agentId,verifier(secret),secret.slice(0,12),Date.parse('9999-12-31T23:59:59.999Z'));
  if(old)db.prepare('UPDATE agent_tokens SET revoked=1,row_version=row_version+1 WHERE id=?').run(String(old.token_id));
  db.prepare("INSERT INTO local_agent_connections VALUES('codex',?,?,1,1,?) ON CONFLICT(provider) DO UPDATE SET token_id=excluded.token_id,enabled=1,row_version=row_version+1,scopes=excluded.scopes").run(agentId,tokenId,JSON.stringify(scopes));
  db.prepare('INSERT INTO identity_events(object_id,actor_id,action,created_at,payload) VALUES(?,?,?,?,?)').run(agentId,store.identity.owner_id,'codex.connected',new Date(clock()).toISOString(),JSON.stringify({all_projects:true,token_id:tokenId}));return status();
 });}catch(error){effects.rollback?.();if(error instanceof Error&&/^(?:CODEX_SKILL_MODIFIED|PROFILE_ALREADY_CONFIGURED|PROFILE_STORAGE_DENIED|OS_SECRET_STORE_UNAVAILABLE)$/.test(error.message))return reject(reply,409,error.message);throw error;}});
 app.delete<{Body:{reason:string}}>('/local/codex-connection',{schema:{body:{type:'object',additionalProperties:false,required:['reason'],properties:{reason:{type:'string',minLength:1,maxLength:2000}}}}},async(request,reply)=>command(store,request,reply,200,()=>{
  if(agentActor(request))throw new CommandError(403,'FORBIDDEN');match(request,status().etag);if(!request.body.reason.trim())throw new CommandError(422,'VALIDATION_FAILED');const old=db.prepare("SELECT token_id FROM local_agent_connections WHERE provider='codex'").get();if(old){db.prepare('UPDATE agent_tokens SET revoked=1,row_version=row_version+1 WHERE id=?').run(String(old.token_id));db.prepare("UPDATE local_agent_connections SET enabled=0,row_version=row_version+1 WHERE provider='codex'").run();db.prepare('INSERT INTO identity_events(object_id,actor_id,action,created_at,payload) VALUES(?,?,?,?,?)').run(String(old.token_id),store.identity.owner_id,'codex.revoked',new Date(clock()).toISOString(),JSON.stringify({reason:request.body.reason}));}return status();
 }));
}
