import {agentActor} from './agents.ts';
import {randomBytes,randomUUID} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {auditIdentity,command,CommandError,digest,match,reject} from './commands.ts';

type Row=Record<string,string|number|bigint|Uint8Array|null>;
type Input={title?:string;body?:string;node_id?:string|null;archived?:boolean;source_reference_id?:string|null;language?:string;source_label?:string};
const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};

export function registerSpecs(app:FastifyInstance,store:Store,clock:()=>number){
  const {db,identity}=store;
  function project(id:string,write=false){
    const row=db.prepare('SELECT * FROM projects WHERE id=? AND workspace_id=?').get(id,identity.workspace_id);
    if(!row)throw new CommandError(404,'NOT_FOUND');
    if(write&&row.archived)throw new CommandError(409,'ARCHIVED');
    return row;
  }
  function node(projectId:string,id:string|null){
    const seen=new Set<string>();
    while(id){
      if(seen.has(id))throw new CommandError(409,'DEPENDENCY_CYCLE');seen.add(id);
      const row=db.prepare('SELECT parent_id,archived FROM nodes WHERE id=? AND project_id=?').get(id,projectId);
      if(!row)throw new CommandError(404,'NOT_FOUND');
      if(row.archived)throw new CommandError(409,'ARCHIVED');
      id=row.parent_id===null?null:String(row.parent_id);
    }
  }
  function source(id:string){const row=db.prepare('SELECT record FROM spec_import_sources WHERE spec_id=?').get(id);return row?JSON.parse(String(row.record)):null;}
  function sourceMeta(id:string){const raw=source(id);if(!raw)return null;const {body:_,title:__,language:___,...metadata}=raw;return metadata;}
  function document(row:Row){return {id:String(row.id),etag:`"spec-${row.id}-v${row.row_version}"`,project_id:String(row.project_id),node_id:row.node_id,title:String(row.title),draft_body:row.draft_body,published_revision:row.published_revision,archived:!!row.archived,source_reference_id:row.source_reference_id,import_source:sourceMeta(String(row.id)),language:String(row.language)};}
  function find(id:string){const row=db.prepare('SELECT specs.* FROM specs JOIN projects ON projects.id=specs.project_id WHERE specs.id=? AND projects.workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');return row;}
  function audit(projectId:string,id:string,action:string,payload:object){
    db.prepare('INSERT INTO hierarchy_events(project_id,object_id,action,actor_id,created_at,payload) VALUES (?,?,?,?,?,?)').run(projectId,id,action,auditIdentity(store).actor_id,new Date(clock()).toISOString(),JSON.stringify({...payload,...auditIdentity(store)}));
    db.prepare('UPDATE projects SET row_version=row_version+1 WHERE id=?').run(projectId);
  }
  function validate(input:Input,projectId:string){
    if(input.title!==undefined&&(!input.title.trim()||input.title.length>200))throw new CommandError(422,'VALIDATION_FAILED',{field:'title'});
    if(input.body!==undefined&&Buffer.byteLength(input.body)>1024*1024)throw new CommandError(413,'PAYLOAD_TOO_LARGE');
    if(input.language!==undefined&&(!input.language.trim()||input.language.length>64))throw new CommandError(422,'VALIDATION_FAILED',{field:'language'});
    if(input.source_label!==undefined&&(!input.source_label.trim()||input.source_label.length>200||/[\u0000-\u001f\u007f]/.test(input.source_label)))throw new CommandError(422,'VALIDATION_FAILED',{field:'source_label'});
    if(input.source_reference_id&&!db.prepare('SELECT id FROM project_references WHERE id=? AND project_id=? AND archived=0').get(input.source_reference_id,projectId))throw new CommandError(404,'NOT_FOUND');
  }
  for(const imported of [false,true])app.post<{Params:{id:string};Body:Input}>(`/projects/:id/specs${imported?'/import':''}`,{schema:{params,body:{$ref:imported?'SpecImportRequest#':'SpecCreate#'},response:{201:{$ref:'SpecDocumentResponse#'}}}},async(request,reply)=>command(store,request,reply,201,()=>{
    project(request.params.id,true);validate(request.body,request.params.id);node(request.params.id,request.body.node_id??null);
    const id=randomUUID();
    db.prepare('INSERT INTO specs(id,project_id,node_id,title,draft_body,source_reference_id,language) VALUES (?,?,?,?,?,?,?)').run(id,request.params.id,request.body.node_id??null,request.body.title!,request.body.body!,request.body.source_reference_id??null,request.body.language??'und');
    if(imported){const sourceReference=request.body.source_reference_id?JSON.parse(String(db.prepare('SELECT record FROM project_references WHERE id=? AND project_id=?').get(request.body.source_reference_id,request.params.id)!.record)):null;const referenceSnapshot=sourceReference?Object.fromEntries(['id','etag','kind','locator','provenance','access_condition','language'].map(key=>[key,sourceReference[key]])):null;const original={id:randomUUID(),spec_id:id,kind:'pasted_text',source_reference:referenceSnapshot,title:request.body.title,body:request.body.body,language:request.body.language??'und',label:request.body.source_label?.trim()??'粘贴文本',sha256:digest(request.body.body!),normalized_sha256:digest(request.body.body!.replace(/\r\n?/g,'\n')),created_at:new Date(clock()).toISOString(),actor_id:auditIdentity(store).actor_id,session_id:agentActor(request)?.sessionId??null};db.prepare('INSERT INTO spec_import_sources(id,spec_id,record) VALUES (?,?,?)').run(original.id,id,JSON.stringify(original));}
    audit(request.params.id,id,imported?'spec.imported':'spec.created',{body_sha256:digest(request.body.body!)});
    const result=document(find(id));if(agentActor(request)&&!agentActor(request)!.scopes?.includes('plan:write')){result.draft_body=null;result.import_source=null;}return result;
  }));
  app.get<{Params:{id:string}}>('/specs/:id',{schema:{params,response:{200:{$ref:'SpecDocumentResponse#'}}}},async(request,reply)=>{
    try{const row=find(request.params.id),agent=agentActor(request)&&!agentActor(request)!.scopes?.includes('plan:write');if(agent&&row.published_revision===null)throw new CommandError(404,'NOT_FOUND');const data=document(row);if(agent){data.draft_body=null;data.import_source=null;data.title=String(row.published_title??'Spec');}const tag=agent?data.etag.slice(0,-1)+'-published\"':data.etag;reply.header('ETag',tag);if(request.headers['if-none-match']===tag)return reply.code(304).send();return {data,meta:{request_id:request.id}};}
    catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
  });
  app.get<{Params:{id:string}}>('/specs/:id/source',{schema:{params,response:{200:{$ref:'SpecImportSourceResponse#'}}}},async(request,reply)=>{try{find(request.params.id);if(agentActor(request)&&!agentActor(request)!.scopes?.includes('plan:write'))throw new CommandError(403,'FORBIDDEN');const data=source(request.params.id);if(!data)throw new CommandError(404,'NOT_FOUND');reply.header('ETag','"import-'+data.id+'"');return {data,meta:{request_id:request.id}};}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}});
  app.patch<{Params:{id:string};Body:Input}>('/specs/:id',{schema:{params,body:{$ref:'DraftPatch#'},response:{200:{$ref:'SpecDocumentResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{
    const row=find(request.params.id),old=document(row);match(request,old.etag);project(old.project_id,true);node(old.project_id,old.node_id===null?null:String(old.node_id));validate(request.body,old.project_id);
    if(old.archived&&!(Object.keys(request.body).length===1&&request.body.archived===false))throw new CommandError(409,'ARCHIVED');
    if(request.body.archived===true){
      const unfinished=db.prepare('SELECT record FROM tickets WHERE project_id=?').all(old.project_id).some(row=>{const card=JSON.parse(String(row.record));return !['done','cancelled'].includes(card.state)&&card.definition.spec_ids.includes(old.id);});
      if(unfinished)throw new CommandError(409,'ACTIVE_EXECUTION');
    }
    db.prepare('UPDATE specs SET title=?,draft_body=?,archived=?,row_version=row_version+1 WHERE id=?').run(request.body.title??old.title,request.body.body??(old.draft_body===null?null:String(old.draft_body)),Number(request.body.archived??old.archived),old.id);
    audit(old.project_id,old.id,'spec.draft_updated',{archived:request.body.archived??old.archived,etag:document(find(old.id)).etag});const result=document(find(old.id));if(agentActor(request)&&!agentActor(request)!.scopes?.includes('plan:write')){result.draft_body=null;result.import_source=null;result.title=request.body.title??String(find(old.id).published_title??'Spec');}return result;
  }));
  app.post<{Params:{id:string};Body:{change_note:string}}>('/specs/:id/publish',{schema:{params,body:{$ref:'PublishRequest#'},response:{200:{$ref:'RevisionResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{
    const row=find(request.params.id),doc=document(row);match(request,doc.etag);project(doc.project_id,true);node(doc.project_id,doc.node_id===null?null:String(doc.node_id));
    if(doc.archived)throw new CommandError(409,'ARCHIVED');
    if(!request.body.change_note.trim()||!String(doc.draft_body??'').trim())throw new CommandError(422,'VALIDATION_FAILED',{field:request.body.change_note.trim()?'body':'change_note'});
    const body=String(doc.draft_body).replace(/\r\n?/g,'\n');
    const revision={id:randomUUID(),document_id:doc.id,revision:Number(doc.published_revision??0)+1,body,sha256:digest(body),published_at:new Date(clock()).toISOString(),actor_id:auditIdentity(store).actor_id,document_kind:'spec',import_source_id:source(doc.id)?.id??null};
    db.prepare('INSERT INTO spec_revisions(id,document_id,revision,body,sha256,published_at,actor_id,change_note,import_source_id) VALUES (?,?,?,?,?,?,?,?,?)').run(revision.id,doc.id,revision.revision,revision.body,revision.sha256,revision.published_at,revision.actor_id,request.body.change_note,revision.import_source_id);
    db.prepare('UPDATE specs SET published_revision=?,published_title=title,row_version=row_version+1 WHERE id=?').run(revision.revision,doc.id);
    for(const row of db.prepare('SELECT id,record,active_execution_id FROM tickets WHERE project_id=?').all(doc.project_id)){
      const card=JSON.parse(String(row.record));
      if(card.definition.spec_ids.includes(doc.id)&&(row.active_execution_id!==null||card.state==='in_progress')){
        card.attention={kind:'context_changed',summary:'引用的 Spec 已发布新版本，请重新核对'};card.row_version++;card.etag=`"ticket-${card.id}-v${card.row_version}"`;
        db.prepare('UPDATE tickets SET record=? WHERE id=?').run(JSON.stringify(card),card.id);
        audit(doc.project_id,card.id,'context.invalidated',{spec_id:doc.id,revision:revision.revision});
      }
    }
    audit(doc.project_id,doc.id,'spec.published',{revision:revision.revision,sha256:revision.sha256,change_note:request.body.change_note});
    return {...revision,etag:document(find(doc.id)).etag};
  }));
  app.get<{Params:{id:string;revision:string}}>('/specs/:id/revisions/:revision',{schema:{params:{...params,required:['id','revision'],properties:{...params.properties,revision:{type:'string',pattern:'^[1-9][0-9]{0,8}$'}}},response:{200:{$ref:'RevisionResponse#'}}}},async(request,reply)=>{
    try{find(request.params.id);const row=db.prepare('SELECT * FROM spec_revisions WHERE document_id=? AND revision=?').get(request.params.id,Number(request.params.revision));if(!row)throw new CommandError(404,'NOT_FOUND');reply.header('ETag','"revision-'+row.sha256+'"');return {data:{...row,document_kind:'spec'},meta:{request_id:request.id}};}
    catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
  });
  app.get<{Params:{id:string};Querystring:{limit?:string;cursor?:string;include_archived?:string}}>('/projects/:id/specs',{schema:{params,querystring:{type:'object',additionalProperties:false,properties:{include_archived:{type:'string',enum:['true','false']},limit:{type:'string',pattern:'^(?:[1-9]|[1-9][0-9]|100)$'},cursor:{type:'string',maxLength:128}}},response:{200:{$ref:'SpecDocumentListResponse#'}}}},async(request,reply)=>{
    try{
      project(request.params.id);const rows=db.prepare('SELECT * FROM specs WHERE project_id=? ORDER BY id').all(request.params.id).filter(row=>request.query.include_archived==='true'||!row.archived).filter(row=>{if(agentActor(request)&&!agentActor(request)!.scopes?.includes('plan:write')&&row.published_revision===null)return false;try{node(request.params.id,row.node_id===null?null:String(row.node_id));return true;}catch(error){if(error instanceof CommandError)return false;throw error;}});
      const limit=Number(request.query.limit??50),scope=digest(identity.workspace_id+':specs:'+request.params.id+':'+(agentActor(request)?.id??'owner')+':'+(request.query.include_archived??'false')+':'+(agentActor(request)?.scopes?.includes('plan:write')?'editor':'reader')),signature=digest(JSON.stringify(rows.map(row=>[row.id,row.row_version])));let offset=0;
      if(request.query.cursor){const saved=db.prepare('SELECT * FROM hierarchy_cursors WHERE token=?').get(request.query.cursor);if(!saved||saved.scope!==scope||saved.signature!==signature||Number(saved.page_limit)!==limit||Number(saved.expires_at)<=clock())throw new CommandError(409,'CURSOR_EXPIRED');offset=Number(saved.page_offset);}
      let next:string|null=null;
      if(offset+limit<rows.length){db.prepare('DELETE FROM hierarchy_cursors WHERE expires_at<=?').run(clock());const saved=db.prepare('SELECT token FROM hierarchy_cursors WHERE scope=? AND signature=? AND page_offset=? AND page_limit=?').get(scope,signature,offset+limit,limit);if(saved)next=String(saved.token);else{next=randomBytes(32).toString('hex');db.prepare('INSERT INTO hierarchy_cursors VALUES (?,?,?,?,?,?)').run(next,scope,signature,offset+limit,limit,clock()+15*60*1000);}}
      return {data:rows.slice(offset,offset+limit).map(row=>{const data=document(row);if(agentActor(request)&&!agentActor(request)!.scopes?.includes('plan:write')){data.draft_body=null;data.import_source=null;data.title=String(row.published_title??'Spec');}return data;}),meta:{request_id:request.id},page:{has_more:next!==null,next_cursor:next}};
    }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
  });
}
