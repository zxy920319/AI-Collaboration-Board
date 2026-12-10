import {randomUUID} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {agentActor} from './agents.ts';
import {checkAuthority} from './authority-check.ts';
import {CommandError,digest,reject} from './commands.ts';

export const agentBindingSchema={type:'object',additionalProperties:false,required:['session_key'],properties:{session_key:{type:'string',minLength:1,maxLength:256},project_id:{type:'string',format:'uuid'},native_session_id:{type:'string',pattern:'^[a-zA-Z0-9][a-zA-Z0-9_-]{0,199}$'},cwd:{type:'string',minLength:1,maxLength:4000}}};

/** Natural-key idempotent credential exchange; never stores a plaintext response. */
export function registerAgentBinding(app:FastifyInstance,store:Store,clock:()=>number,verifier:(secret:string)=>string,secretFor:(id:string)=>string){
  const {db}=store;
  app.get<{Querystring:{kind:'ticket'|'execution';id:string}}>('/local/agent/resolve-target',{schema:{querystring:{type:'object',additionalProperties:false,required:['kind','id'],properties:{kind:{enum:['ticket','execution']},id:{type:'string',format:'uuid'}}}}},async(request,reply)=>{const actor=agentActor(request);if(!actor||actor.sessionId)return reject(reply,403,'FORBIDDEN');const row=request.query.kind==='ticket'?db.prepare('SELECT project_id FROM tickets WHERE id=?').get(request.query.id):db.prepare('SELECT t.project_id FROM executions e JOIN tickets t ON t.id=e.ticket_id WHERE e.id=?').get(request.query.id);if(!row||!actor.projects.includes(String(row.project_id)))return reject(reply,404,'NOT_FOUND');return {data:{project_id:String(row.project_id)},meta:{request_id:request.id}};});

  app.post<{Body:{session_key:string;project_id?:string;native_session_id?:string;cwd?:string}}>('/local/agent/bind',{schema:{body:agentBindingSchema,response:{200:{$ref:'SessionCredentialResponse#'}}}},async(request,reply)=>{
    if(!agentActor(request)||agentActor(request)!.sessionId)return reject(reply,403,'FORBIDDEN');
    db.exec('BEGIN IMMEDIATE');
    try{
      checkAuthority(request);
      const actor=agentActor(request)!;
      const projectId=request.body.project_id??(actor.projects.length===1?actor.projects[0]:undefined);
      if(!projectId)throw new CommandError(409,'PROJECT_REQUIRED');
      if(!actor.projects.includes(projectId))throw new CommandError(404,'NOT_FOUND');
      const project=db.prepare('SELECT archived FROM projects WHERE id=?').get(projectId);
      if(!project)throw new CommandError(404,'NOT_FOUND');
      if(project.archived)throw new CommandError(409,'ARCHIVED');
      const bindingKey=digest(request.body.session_key);if(request.body.native_session_id&&request.body.session_key!=='CODEX_THREAD_ID:'+request.body.native_session_id)throw new CommandError(422,'VALIDATION_FAILED');
      let row=db.prepare("SELECT id,active FROM collaboration_sessions WHERE agent_id=? AND project_id=? AND json_extract(record,'$.automatic_binding_key')=?").get(actor.id,projectId,bindingKey);
      const audit=(id:string,action:string,payload:object)=>db.prepare('INSERT INTO identity_events(object_id,actor_id,action,created_at,payload) VALUES (?,?,?,?,?)').run(id,actor.id,action,new Date(clock()).toISOString(),JSON.stringify(payload));
      if(!row){
        const id=randomUUID();
        const record={id,etag:`"session-${id}-v1"`,project_id:projectId,agent_id:actor.id,provider:'external',binding_mode:'unbound',thread_id:request.body.native_session_id??null,directory_grant_id:null,runtime:'unknown',expected_turn_id:null,last_trusted_event_at:null,writer_state:'none',active:true,capabilities:{history_read:false,events_read:false,turn_start:false,turn_steer:false,provider_reply:false,resume:false,open_original:false,unavailable_reason:'EXTERNAL_PARTICIPANT'},provider_auth:'unknown',automatic_binding_key:bindingKey,...(request.body.cwd?{native_cwd:request.body.cwd}:{})};
        db.prepare('INSERT INTO collaboration_sessions(id,project_id,agent_id,record) VALUES (?,?,?,?)').run(id,projectId,actor.id,JSON.stringify(record));
        audit(id,'session.auto_bound',{project_id:projectId,agent_id:actor.id});row={id,active:1};
      }
      if(!row.active)throw new CommandError(401,'TOKEN_REVOKED');
      const sessionId=String(row.id),parent=db.prepare('SELECT expires_at FROM agent_tokens WHERE id=?').get(actor.tokenId)!;
      let credential=db.prepare("SELECT * FROM session_credentials WHERE session_id=? AND token_id=? AND id IN (SELECT object_id FROM identity_events WHERE action='session.credential_auto_created') ORDER BY rowid LIMIT 1").get(sessionId,actor.tokenId);
      if(credential?.revoked)throw new CommandError(401,'TOKEN_REVOKED');
      if(!credential){
        const id=randomUUID(),secret=secretFor(id),expires=Math.min(Number(parent.expires_at),clock()+30*86400000);
        db.prepare('INSERT INTO session_credentials(id,session_id,token_id,verifier,prefix,expires_at) VALUES (?,?,?,?,?,?)').run(id,sessionId,actor.tokenId,verifier(secret),secret.slice(0,12),expires);
        audit(id,'session.credential_auto_created',{session_id:sessionId,token_id:actor.tokenId});
        credential=db.prepare('SELECT * FROM session_credentials WHERE id=?').get(id)!;
      }else if(Number(credential.expires_at)<=clock()+86400000){
        db.prepare('UPDATE session_credentials SET expires_at=?,row_version=row_version+1 WHERE id=?').run(Math.min(Number(parent.expires_at),clock()+30*86400000),String(credential.id));
        audit(String(credential.id),'session.credential_auto_renewed',{session_id:sessionId,token_id:actor.tokenId});
        credential=db.prepare('SELECT * FROM session_credentials WHERE id=?').get(String(credential.id))!;
      }
      const data={id:String(credential.id),etag:`"session-credential-${credential.id}-v${credential.row_version}"`,agent_id:actor.id,session_id:sessionId,token_id:actor.tokenId,prefix:String(credential.prefix),token_secret:secretFor(String(credential.id)),secret_reissue_required:false,expires_at:new Date(Number(credential.expires_at)).toISOString(),revoked:false};
      db.exec('COMMIT');return {data,meta:{request_id:request.id}};
    }catch(error){db.exec('ROLLBACK');if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
  });
}
