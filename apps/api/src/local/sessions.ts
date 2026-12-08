import {stablePage} from './page.ts';
import {randomBytes,randomUUID} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {command,CommandError,digest,match,reject} from './commands.ts';
import {agentActor} from './agents.ts';

const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};
const pageQuery={type:'object',additionalProperties:false,properties:{limit:{type:'string',pattern:'^(?:[1-9]|[1-9][0-9]|100)$'},cursor:{type:'string',maxLength:128}}};
export function registerSessions(app:FastifyInstance,store:Store,clock:()=>number,verifier:(secret:string)=>string){
  const {db,identity}=store;
  function project(id:string,write=false){const row=db.prepare('SELECT archived FROM projects WHERE id=? AND workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');if(write&&row.archived)throw new CommandError(409,'ARCHIVED');}
  function session(id:string){const row=db.prepare('SELECT s.* FROM collaboration_sessions s JOIN projects p ON p.id=s.project_id WHERE s.id=? AND p.workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');return JSON.parse(String(row.record));}
  function audit(id:string,action:string,payload:object){db.prepare('INSERT INTO identity_events(object_id,actor_id,action,created_at,payload) VALUES (?,?,?,?,?)').run(id,identity.owner_id,action,new Date(clock()).toISOString(),JSON.stringify(payload));}
  function credential(id:string){
    const row=db.prepare('SELECT c.*,s.agent_id FROM session_credentials c JOIN collaboration_sessions s ON s.id=c.session_id JOIN projects p ON p.id=s.project_id WHERE c.id=? AND p.workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');
    return {id:String(row.id),etag:`"session-credential-${id}-v${row.row_version}"`,agent_id:String(row.agent_id),session_id:String(row.session_id),token_id:String(row.token_id),prefix:String(row.prefix),token_secret:null as string|null,secret_reissue_required:false,expires_at:new Date(Number(row.expires_at)).toISOString(),revoked:!!row.revoked};
  }
  app.post<{Params:{id:string};Body:{agent_id:string;provider:string;binding_mode:string;directory_grant_id:string|null;external_thread_id?:string|null}}>('/projects/:id/sessions',{schema:{params,body:{$ref:'SessionCreate#'},response:{201:{$ref:'CollaborationSessionResponse#'}}}},async(request,reply)=>command(store,request,reply,201,()=>{
    project(request.params.id,true);const input=request.body,agent=db.prepare('SELECT disabled FROM agents WHERE id=? AND workspace_id=?').get(input.agent_id,identity.workspace_id);if(!agent)throw new CommandError(404,'NOT_FOUND');if(agent.disabled)throw new CommandError(403,'AGENT_DISABLED');
    if(input.directory_grant_id&&!db.prepare('SELECT id FROM directory_grants WHERE id=? AND revoked=0').get(input.directory_grant_id))throw new CommandError(403,'DIRECTORY_DENIED');
    if(input.provider==='external'&&(input.binding_mode!=='managed'||input.directory_grant_id||input.external_thread_id))throw new CommandError(422,'VALIDATION_FAILED');
    if(input.binding_mode==='external_import')throw new CommandError(409,'CAPABILITY_UNAVAILABLE');
    if(input.external_thread_id&&(input.binding_mode!=='link_only'||input.external_thread_id.length>200))throw new CommandError(422,'VALIDATION_FAILED');
    const id=randomUUID(),record={id,etag:`"session-${id}-v1"`,project_id:request.params.id,agent_id:input.agent_id,provider:input.provider,binding_mode:input.binding_mode==='link_only'?'link_only':'unbound',thread_id:input.binding_mode==='link_only'?input.external_thread_id??null:null,directory_grant_id:input.directory_grant_id,runtime:'unknown',expected_turn_id:null,last_trusted_event_at:null,writer_state:'none',active:true,capabilities:{history_read:false,events_read:false,turn_start:false,turn_steer:false,provider_reply:false,resume:false,open_original:false,unavailable_reason:input.provider==='external'?'EXTERNAL_PARTICIPANT':'ADAPTER_NOT_CONNECTED'},provider_auth:'unknown'};
    db.prepare('INSERT INTO collaboration_sessions(id,project_id,agent_id,record) VALUES (?,?,?,?)').run(id,record.project_id,input.agent_id,JSON.stringify(record));audit(id,'session.created',{agent_id:input.agent_id,project_id:record.project_id});return record;
  }));
  app.get<{Params:{id:string}}>('/sessions/:id',{schema:{params,response:{200:{$ref:'CollaborationSessionResponse#'}}}},async(request,reply)=>{try{const data=session(request.params.id);reply.header('ETag',data.etag);return {data,meta:{request_id:request.id}};}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}});
  app.get<{Params:{id:string};Querystring:{limit?:string;cursor?:string}}>('/projects/:id/sessions',{schema:{params,querystring:pageQuery,response:{200:{$ref:'CollaborationSessionListResponse#'}}}},async(request,reply)=>{
    try{
      project(request.params.id);const rows=db.prepare('SELECT id,record FROM collaboration_sessions WHERE project_id=? ORDER BY id').all(request.params.id),limit=Number(request.query.limit??50),scope=digest(identity.workspace_id+':sessions:'+request.params.id),signature=digest(JSON.stringify(rows));let offset=0;
      if(request.query.cursor){const row=db.prepare('SELECT * FROM hierarchy_cursors WHERE token=?').get(request.query.cursor);if(!row||row.scope!==scope||row.signature!==signature||Number(row.page_limit)!==limit||Number(row.expires_at)<=clock())throw new CommandError(409,'CURSOR_EXPIRED');offset=Number(row.page_offset);}
      let next:string|null=null;if(offset+limit<rows.length){db.prepare('DELETE FROM hierarchy_cursors WHERE expires_at<=?').run(clock());const saved=db.prepare('SELECT token FROM hierarchy_cursors WHERE scope=? AND signature=? AND page_offset=? AND page_limit=?').get(scope,signature,offset+limit,limit);if(saved)next=String(saved.token);else{next=randomBytes(32).toString('hex');db.prepare('INSERT INTO hierarchy_cursors VALUES (?,?,?,?,?,?)').run(next,scope,signature,offset+limit,limit,clock()+900000);}}
      return {data:rows.slice(offset,offset+limit).map(row=>JSON.parse(String(row.record))),meta:{request_id:request.id},page:{has_more:next!==null,next_cursor:next}};
    }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
  });
  app.get<{Params:{id:string}}>('/sessions/:id/credentials',{schema:{params,querystring:pageQuery,response:{200:{$ref:'SessionCredentialListResponse#'}}}},async(request,reply)=>{
    try{session(request.params.id);const items=db.prepare('SELECT id FROM session_credentials WHERE session_id=? ORDER BY id').all(request.params.id).map(row=>credential(String(row.id)));return stablePage(store,clock,request,'owner:session-credentials:'+request.params.id,items);}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
  });
  app.post<{Params:{id:string};Body:{token_id:string;expires_at?:string}}>('/sessions/:id/credentials',{schema:{params,body:{$ref:'SessionCredentialCreate#'},response:{201:{$ref:'SessionCredentialResponse#'}}}},async(request,reply)=>command(store,request,reply,201,()=>{
    const s=session(request.params.id);project(s.project_id,true);
    const parent=db.prepare('SELECT t.*,a.disabled FROM agent_tokens t JOIN agents a ON a.id=t.agent_id WHERE t.id=? AND a.id=? AND a.workspace_id=?').get(request.body.token_id,s.agent_id,identity.workspace_id);
    if(!parent)throw new CommandError(404,'NOT_FOUND');if(parent.revoked||Number(parent.expires_at)<=clock())throw new CommandError(401,'TOKEN_REVOKED');if(parent.disabled)throw new CommandError(403,'AGENT_DISABLED');
    if(!db.prepare('SELECT token_id FROM token_grants WHERE token_id=? AND project_id=?').get(String(parent.id),s.project_id))throw new CommandError(404,'NOT_FOUND');
    const expires=request.body.expires_at?Date.parse(request.body.expires_at):Number(parent.expires_at);if(!Number.isFinite(expires)||expires<=clock()||expires>Number(parent.expires_at))throw new CommandError(422,'VALIDATION_FAILED',{field:'expires_at'});
    const id=randomUUID(),secret='acs_'+randomBytes(32).toString('hex');db.prepare('INSERT INTO session_credentials(id,session_id,token_id,verifier,prefix,expires_at) VALUES (?,?,?,?,?,?)').run(id,s.id,String(parent.id),verifier(secret),secret.slice(0,12),expires);
    audit(id,'session.credential_created',{session_id:s.id,token_id:String(parent.id)});return {...credential(id),token_secret:secret as string|null};
  },data=>({...data,token_secret:null,secret_reissue_required:true})));
  app.post<{Params:{id:string};Body:{reason:string}}>('/session-credentials/:id/revoke',{schema:{params,body:{$ref:'ReasonRequest#'},response:{200:{$ref:'SessionCredentialResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{
    const old=credential(request.params.id);match(request,old.etag);if(!request.body.reason.trim())throw new CommandError(422,'VALIDATION_FAILED',{field:'reason'});
    db.prepare('UPDATE session_credentials SET revoked=1,row_version=row_version+1 WHERE id=?').run(old.id);audit(old.id,'session.credential_revoked',{reason:request.body.reason});return credential(old.id);
  }));
  app.post<{Params:{id:string};Body:{session_id:string;revision:number;sha256:string}}>('/projects/:id/instruction/acks',{schema:{params,body:{$ref:'InstructionAckRequest#'},response:{201:{$ref:'InstructionAckResponse#'}}}},async(request,reply)=>command(store,request,reply,201,()=>{
    const id=request.params.id,input=request.body,s=session(input.session_id);project(id,true);if(s.project_id!==id)throw new CommandError(404,'NOT_FOUND');
    const actor=agentActor(request);if(actor&&actor.sessionId!==s.id)throw new CommandError(403,'FORBIDDEN');
    const current=db.prepare('SELECT r.revision,r.sha256 FROM instructions i JOIN instruction_revisions r ON r.project_id=i.project_id AND r.revision=i.published_revision WHERE i.project_id=?').get(id);
    if(!current||current.revision!==input.revision||current.sha256!==input.sha256)throw new CommandError(409,'CONTEXT_STALE');
    db.prepare('INSERT OR IGNORE INTO instruction_acks VALUES (?,?,?,?,?)').run(id,s.id,input.revision,input.sha256,new Date(clock()).toISOString());const row=db.prepare('SELECT * FROM instruction_acks WHERE session_id=? AND revision=?').get(s.id,input.revision)!;
    db.prepare('INSERT INTO identity_events(object_id,actor_id,action,created_at,payload) VALUES (?,?,?,?,?)').run(s.id,actor?.id??identity.owner_id,'instruction.acknowledged',new Date(clock()).toISOString(),JSON.stringify({session_id:s.id,revision:input.revision}));
    return {project_id:id,session_id:s.id,revision:input.revision,sha256:input.sha256,acknowledged_at:String(row.acknowledged_at),etag:`"ack-${s.id}-${input.revision}"`};
  }));
  app.get<{Params:{id:string};Querystring:{limit?:string;cursor?:string}}>('/projects/:id/instruction/acks',{schema:{params,querystring:pageQuery,response:{200:{$ref:'InstructionAckListResponse#'}}}},async(request,reply)=>{
    try{
      project(request.params.id);const rows=db.prepare('SELECT a.* FROM instruction_acks a WHERE a.project_id=? AND a.revision=(SELECT max(b.revision) FROM instruction_acks b WHERE b.session_id=a.session_id) ORDER BY a.session_id').all(request.params.id),limit=Number(request.query.limit??50),scope=digest(identity.workspace_id+':acks:'+request.params.id),signature=digest(JSON.stringify(rows));let offset=0;
      if(request.query.cursor){const row=db.prepare('SELECT * FROM hierarchy_cursors WHERE token=?').get(request.query.cursor);if(!row||row.scope!==scope||row.signature!==signature||Number(row.page_limit)!==limit||Number(row.expires_at)<=clock())throw new CommandError(409,'CURSOR_EXPIRED');offset=Number(row.page_offset);}
      let next:string|null=null;if(offset+limit<rows.length){db.prepare('DELETE FROM hierarchy_cursors WHERE expires_at<=?').run(clock());const saved=db.prepare('SELECT token FROM hierarchy_cursors WHERE scope=? AND signature=? AND page_offset=? AND page_limit=?').get(scope,signature,offset+limit,limit);if(saved)next=String(saved.token);else{next=randomBytes(32).toString('hex');db.prepare('INSERT INTO hierarchy_cursors VALUES (?,?,?,?,?,?)').run(next,scope,signature,offset+limit,limit,clock()+900000);}}
      return {data:rows.slice(offset,offset+limit),meta:{request_id:request.id},page:{has_more:next!==null,next_cursor:next}};
    }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
  });
}
