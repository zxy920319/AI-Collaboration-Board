import {defaultInstructions} from './default-instructions.ts';
import {agentActor} from './agents.ts';
import {randomUUID} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {auditIdentity,command,CommandError,digest,match,reject} from './commands.ts';

const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};
export function registerInstructions(app:FastifyInstance,store:Store,clock:()=>number){
  const {db,identity}=store;
  function project(id:string,write=false){
    const row=db.prepare('SELECT archived FROM projects WHERE id=? AND workspace_id=?').get(id,identity.workspace_id);
    if(!row)throw new CommandError(404,'NOT_FOUND');
    if(write&&row.archived)throw new CommandError(409,'ARCHIVED');
  }
  function revision(id:string,no:number){
    const row=db.prepare('SELECT * FROM instruction_revisions WHERE project_id=? AND revision=?').get(id,no);
    if(!row)throw new CommandError(404,'NOT_FOUND');
    return {id:String(row.id),document_id:id,revision:Number(row.revision),body:String(row.body),sha256:String(row.sha256),published_at:String(row.published_at),actor_id:String(row.actor_id),document_kind:'instruction'};
  }
  function current(id:string){
    project(id);const row=db.prepare('SELECT * FROM instructions WHERE project_id=?').get(id)!;
    return {default_body:defaultInstructions,project_id:id,etag:`"instruction-${id}-v${row.row_version}"`,draft_body:row.draft_body===null?null:String(row.draft_body),published:row.published_revision===null?null:revision(id,Number(row.published_revision))};
  }
  function audit(id:string,objectId:string,action:string,payload:object){
    db.prepare('INSERT INTO hierarchy_events(project_id,object_id,action,actor_id,created_at,payload) VALUES (?,?,?,?,?,?)').run(id,objectId,action,auditIdentity(store).actor_id,new Date(clock()).toISOString(),JSON.stringify({...payload,...auditIdentity(store)}));
    db.prepare('UPDATE projects SET row_version=row_version+1 WHERE id=?').run(id);
  }
  app.get<{Params:{id:string}}>('/projects/:id/instruction',{schema:{params,response:{200:{$ref:'InstructionDocumentResponse#'}}}},async(request,reply)=>{
    try{const data=current(request.params.id),agent=agentActor(request)&&!agentActor(request)!.scopes?.includes('plan:write');if(agent)data.draft_body=null;const tag=agent?data.etag.slice(0,-1)+'-published\"':data.etag;reply.header('ETag',tag);if(request.headers['if-none-match']===tag)return reply.code(304).send();return {data,meta:{request_id:request.id}};}
    catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
  });
  app.patch<{Params:{id:string};Body:{body:string}}>('/projects/:id/instruction',{schema:{params,body:{$ref:'InstructionPatch#'},response:{200:{$ref:'InstructionDocumentResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{
    const id=request.params.id,old=current(id);match(request,old.etag);project(id,true);
    db.prepare('UPDATE instructions SET draft_body=?,row_version=row_version+1 WHERE project_id=?').run(request.body.body,id);
    audit(id,id,'instruction.draft_updated',{});return current(id);
  }));
  app.post<{Params:{id:string};Body:{change_note:string}}>('/projects/:id/instruction/publish',{schema:{params,body:{$ref:'PublishRequest#'},response:{200:{$ref:'RevisionResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{
    const id=request.params.id,old=current(id);match(request,old.etag);project(id,true);
    if(!request.body.change_note.trim()||!old.draft_body?.trim())throw new CommandError(422,'VALIDATION_FAILED',{field:request.body.change_note.trim()?'body':'change_note'});
    const body=old.draft_body.replace(/\r\n?/g,'\n'),no=(old.published?.revision??0)+1;
    db.prepare('INSERT INTO instruction_revisions VALUES (?,?,?,?,?,?,?,?)').run(randomUUID(),id,no,body,digest(body),new Date(clock()).toISOString(),auditIdentity(store).actor_id,request.body.change_note);
    db.prepare('UPDATE instructions SET published_revision=?,row_version=row_version+1 WHERE project_id=?').run(no,id);
    for(const row of db.prepare('SELECT id,record,active_execution_id FROM tickets WHERE project_id=?').all(id)){
      const card=JSON.parse(String(row.record));
      if(row.active_execution_id!==null||card.state==='in_progress'){
        card.attention={kind:'context_changed',summary:'项目 Instructions 已发布新版本，请重新核对'};card.row_version++;card.etag=`"ticket-${card.id}-v${card.row_version}"`;
        db.prepare('UPDATE tickets SET record=? WHERE id=?').run(JSON.stringify(card),card.id);
        audit(id,card.id,'context.invalidated',{instruction_revision:no});
      }
    }
    audit(id,id,'instruction.published',{revision:no,sha256:digest(body),change_note:request.body.change_note});
    return {...revision(id,no),etag:current(id).etag};
  }));
  app.get<{Params:{id:string;revision:string}}>('/projects/:id/instruction/revisions/:revision',{schema:{params:{...params,required:['id','revision'],properties:{...params.properties,revision:{type:'string',pattern:'^[1-9][0-9]{0,8}$'}}},response:{200:{$ref:'RevisionResponse#'}}}},async(request,reply)=>{
    try{project(request.params.id);const data=revision(request.params.id,Number(request.params.revision));reply.header('ETag','"revision-'+data.sha256+'"');return {data,meta:{request_id:request.id}};}
    catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
  });
}
