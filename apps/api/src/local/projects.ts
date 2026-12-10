import {defaultInstructions} from './default-instructions.ts';
import {withMutationContext} from './mutation-audit.ts';
import {validateRepository,repositoryView,repositoryMeaning} from './repository.ts';
import {CommandError,reject} from './commands.ts';
import {checkAuthority} from './authority-check.ts';
import {agentActor} from './agents.ts';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Store } from './store.ts';
import { contractSchemas } from './schemas.ts';
import {retrospectiveSchemas} from './retrospective-schema.ts';
import {candidateSchemas} from './candidate-schema.ts';
import {backgroundSchemas,normalizeBackground} from './backgrounds.ts';
import { projectOverview } from './counts.ts';

type Row=Record<string,string|number|bigint|Uint8Array|null>;
type Input={name?:string;key?:string;description?:string;default_ticket_type?:'code'|'general';directory_grant_id?:string|null;background?:Record<string,unknown>;archived?:boolean;repository?:unknown};
class DomainError extends Error {status:number;constructor(status:number,code:string){super(code);this.status=status;}}
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const etag=(row:Row)=>`"project-${row.id}-v${row.row_version}"`;
const normalize=(value:unknown):unknown=>Array.isArray(value)?value.map(normalize):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,normalize(v)])):value;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function registerProjects(app:FastifyInstance,store:Store,clock:()=>number) {
  for(const schema of Object.values(contractSchemas)) app.addSchema(schema);
  for(const [name,schema] of Object.entries(retrospectiveSchemas)) app.addSchema({...schema,$id:name});
  for(const [name,schema] of Object.entries(candidateSchemas)) app.addSchema({...schema,$id:name});
  for(const [name,schema] of Object.entries(backgroundSchemas)) app.addSchema({...schema,$id:name});
  const {db,identity}=store;
  const wrap=(request:FastifyRequest,data:unknown,replayed?:boolean)=>({data,meta:{request_id:request.id,...(replayed?{replayed:true}:{})}});
  const fail=(request:FastifyRequest,reply:FastifyReply,status:number,code:string)=>reply.code(status).send({error:{code,message:code,retryable:status===503},meta:{request_id:request.id}});
  const project=(row:Row)=>({id:row.id,etag:etag(row),key:row.key,name:row.name,description:row.description,workspace_id:row.workspace_id,
    default_ticket_type:row.default_ticket_type,directory_grant_id:row.directory_grant_id,archived:!!row.archived,background:JSON.parse(String(row.background)),
    repository_configuration_revision:Number(row.repository_revision),repository:row.repository?repositoryView(JSON.parse(String(row.repository))):null,row_version:Number(row.row_version),...projectOverview(store,String(row.id)),created_at:row.created_at});
  const find=(id:string)=>db.prepare('SELECT * FROM projects WHERE id=? AND workspace_id=?').get(id,identity.workspace_id);
  const visible=(request:FastifyRequest)=>{const a=agentActor(request);return a?{sql:' AND id IN ('+(a.projects.map(()=>'?').join(',')||'NULL')+')',values:a.projects}:{sql:'',values:[] as string[]};};
  const revision=(request:FastifyRequest)=>{const filter=visible(request);return digest(JSON.stringify(db.prepare('SELECT id,row_version FROM projects WHERE workspace_id=?'+filter.sql+' ORDER BY id').all(identity.workspace_id,...filter.values)));};
  function validate(input:Input,projectId?:string) {
    if(input.repository)validateRepository(input.repository as Parameters<typeof validateRepository>[0]);
    if(input.name!==undefined&&(!input.name.trim()||input.name.length>200)) throw new DomainError(422,'VALIDATION_FAILED');
    if(input.directory_grant_id&&!db.prepare('SELECT id FROM directory_grants WHERE id=? AND revoked=0').get(input.directory_grant_id)) throw new DomainError(403,'DIRECTORY_DENIED');
    if(input.background)input.background=normalizeBackground(store,projectId,input.background);
  }
  function write(request:FastifyRequest,reply:FastifyReply,status:number,operation:()=>Row) {
    const key=request.headers['idempotency-key'];
    if(!key) return fail(request,reply,428,'PRECONDITION_REQUIRED');
    if(typeof key!=='string'||!uuid.test(key)) return fail(request,reply,400,'VALIDATION_FAILED');
    const actor=agentActor(request);
    const principal=actor?actor.id+':'+actor.sessionId:identity.owner_id;
    const scope=`${identity.workspace_id}:${principal}:${request.method}:${request.url.split('?')[0]}`;
    const inputHash=digest(JSON.stringify(normalize(request.body)));
    db.exec('BEGIN IMMEDIATE');
    try {
      checkAuthority(request);
      const previous=db.prepare('SELECT * FROM idempotency WHERE scope=? AND key=?').get(scope,key);
      if(previous) {
        if(previous.input_hash!==inputHash) throw new DomainError(409,'IDEMPOTENCY_KEY_REUSED');
        const result=JSON.parse(String(previous.response));if(result.repository)result.repository=repositoryView(result.repository);db.exec('COMMIT');
        return reply.code(status).header('ETag',result.etag).send(wrap(request,result,true));
      }
      const data=project(withMutationContext({request_id:request.id,actor_id:actor?.id??identity.owner_id,session_id:actor?.sessionId??null,source:actor?'session':'owner',reason:actor?.planningReason??null,operation:request.method+' '+request.routeOptions.url},operation));
      db.prepare('INSERT INTO idempotency VALUES (?,?,?,?)').run(scope,key,inputHash,JSON.stringify(data));
      db.exec('COMMIT');
      return reply.code(status).header('ETag',data.etag).send(wrap(request,data));
    } catch(error) {
      db.exec('ROLLBACK');
      if(error instanceof CommandError)return reject(reply,error.status,error.message,error.details);
      if(error instanceof DomainError)return fail(request,reply,error.status,error.message);
      throw error;
    }
  }
  app.get<{Querystring:{limit?:string;cursor?:string}}>('/projects',{
    schema:{querystring:{type:'object',additionalProperties:false,properties:{limit:{type:'string',pattern:'^(?:[1-9]|[1-9][0-9]|100)$',default:'50'},cursor:{type:'string',maxLength:128}}},response:{200:{$ref:'ProjectListResponse#'}}},
  },async(request,reply)=>{
    const limit=Number(request.query.limit??50);let after='';let afterCreated='';const currentRevision=revision(request);const filter=visible(request),cursorScope=identity.workspace_id+':'+(agentActor(request)?.id??identity.owner_id);
    if(request.query.cursor) {
      const cursor=db.prepare('SELECT * FROM project_cursors WHERE token_hash=? AND workspace_id=?').get(digest(request.query.cursor),cursorScope);
      if(!cursor||Number(cursor.expires_at)<=clock()||cursor.revision!==currentRevision||Number(cursor.page_limit)!==limit)
        return fail(request,reply,409,'CURSOR_EXPIRED');
      after=String(cursor.after_id);
      afterCreated=String(cursor.after_created_at);
    }
    const rows=db.prepare('SELECT * FROM projects WHERE workspace_id=?'+filter.sql+' AND (created_at>? OR (created_at=? AND id>?)) ORDER BY created_at,id LIMIT ?').all(identity.workspace_id,...filter.values,afterCreated,afterCreated,after,limit+1);
    const hasMore=rows.length>limit;rows.splice(limit);let next:string|null=null;
    if(hasMore) {
      db.prepare('DELETE FROM project_cursors WHERE expires_at<=?').run(clock());
      if(Number(db.prepare('SELECT count(*) AS n FROM project_cursors').get()!.n)>=1024) return fail(request,reply,429,'RATE_LIMITED');
      const reusable=db.prepare('SELECT token FROM project_cursors WHERE workspace_id=? AND from_id=? AND from_created_at=? AND page_limit=? AND revision=? AND expires_at>? AND token IS NOT NULL').get(cursorScope,after,afterCreated,limit,currentRevision,clock());
      if(reusable) next=String(reusable.token);
      else {
        next=randomBytes(32).toString('hex');
        db.prepare('INSERT INTO project_cursors(token_hash,workspace_id,after_id,page_limit,revision,expires_at,token,after_created_at,from_created_at,from_id) VALUES (?,?,?,?,?,?,?,?,?,?)')
          .run(digest(next),cursorScope,String(rows.at(-1)!.id),limit,currentRevision,clock()+15*60*1000,next,String(rows.at(-1)!.created_at),afterCreated,after);
      }
    }
    const collectionTag='"projects-'+digest(currentRevision+':'+limit+':'+afterCreated+':'+after+':'+next)+'"';
    reply.header('ETag',collectionTag);
    if(request.headers['if-none-match']===collectionTag) return reply.code(304).send();
    return {...wrap(request,rows.map(project)),page:{next_cursor:next,has_more:hasMore}};
  });
  app.post<{Body:Input}>('/projects',{schema:{body:{$ref:'ProjectCreate#'},response:{201:{$ref:'ProjectResponse#'}}}},async(request,reply)=>write(request,reply,201,()=>{
    const input=request.body;validate(input);
    if(db.prepare('SELECT id FROM projects WHERE workspace_id=? AND key=?').get(identity.workspace_id,input.key!)) throw new DomainError(409,'VALIDATION_FAILED');
    const id=randomUUID();
    const background=input.background??{kind:'solid',asset_id:null,color:'#f5f2eb',shade_percent:0,photographer:null,source_url:null};
    db.prepare('INSERT INTO projects(id,workspace_id,key,name,description,default_ticket_type,directory_grant_id,background,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(id,identity.workspace_id,input.key!,input.name!,input.description??'',input.default_ticket_type!,input.directory_grant_id??null,JSON.stringify(background),new Date(clock()).toISOString());
    db.prepare('INSERT INTO instructions(project_id,draft_body) VALUES (?,?)').run(id,defaultInstructions);
    db.prepare('INSERT INTO tool_manifest_revisions VALUES (?,?,?,?,?,?)').run(id,0,digest('[]'),'[]',new Date(clock()).toISOString(),agentActor(request)?.id??identity.owner_id);
    return find(id)!;
  }));
  const params={type:'object',required:['id'],additionalProperties:false,properties:{id:{type:'string',format:'uuid'}}};
  app.get<{Params:{id:string}}>('/projects/:id',{schema:{params,response:{200:{$ref:'ProjectResponse#'}}}},async(request,reply)=>{
    const row=find(request.params.id);if(!row) return fail(request,reply,404,'NOT_FOUND');
    reply.header('ETag',etag(row));if(request.headers['if-none-match']===etag(row)) return reply.code(304).send();
    return wrap(request,project(row));
  });
  app.patch<{Params:{id:string};Body:Input}>('/projects/:id',{schema:{params,body:{$ref:'ProjectPatch#'},response:{200:{$ref:'ProjectResponse#'}}}},async(request,reply)=>write(request,reply,200,()=>{
    const row=find(request.params.id);if(!row) throw new DomainError(404,'NOT_FOUND');
    if(!request.headers['if-match']) throw new DomainError(428,'PRECONDITION_REQUIRED');
    if(request.headers['if-match']!==etag(row)) throw new DomainError(412,'VERSION_MISMATCH');
    const input=request.body;validate(input,String(row.id));
    if(row.archived&&Object.keys(input).some(k=>k!=='archived')) throw new DomainError(409,'ARCHIVED');
    if(input.archived===true&&db.prepare("SELECT id FROM tickets WHERE project_id=? AND (active_execution_id IS NOT NULL OR json_extract(record,'$.state')='in_progress') LIMIT 1").get(String(row.id)))throw new DomainError(409,'ACTIVE_EXECUTION');
    const oldRepository=row.repository?JSON.parse(String(row.repository)):null;
    const repository=input.repository?{...(input.repository as Record<string,unknown>),id:oldRepository?.id??randomUUID()}:oldRepository;
    const repositoryChanged=JSON.stringify(repositoryMeaning(repository))!==JSON.stringify(repositoryMeaning(oldRepository));
    db.prepare('UPDATE projects SET name=?,description=?,archived=?,directory_grant_id=?,background=?,repository=?,repository_revision=repository_revision+?,row_version=row_version+1 WHERE id=? AND workspace_id=?')
      .run(input.name??String(row.name),input.description??String(row.description),input.archived===undefined?Number(row.archived):Number(input.archived),input.directory_grant_id===undefined?(row.directory_grant_id??null):input.directory_grant_id,
        input.background?JSON.stringify(input.background):String(row.background),repository?JSON.stringify(repository):null,Number(repositoryChanged),String(row.id),identity.workspace_id);
    return find(String(row.id))!;
  }));
}
