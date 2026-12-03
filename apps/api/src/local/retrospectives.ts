import {randomUUID} from 'node:crypto';
import type {FastifyInstance, FastifyRequest, FastifyReply} from 'fastify';
import type {Store} from './store.ts';
import type {registerHierarchy} from './hierarchy.ts';
import {agentActor} from './agents.ts';
import {auditIdentity, command, CommandError, match, reject} from './commands.ts';
import {pageQuery, stablePage} from './page.ts';
import {ifNoneMatch} from './conditional.ts';

type Input={scope:'ticket'|'board';ticket_id:string|null;node_id?:string|null;title:string;body:string;source_ids:string[];
 unknowns?:string[];user_instruction:string;authorization_decision_id?:string|null};
type Patch=Partial<Pick<Input,'title'|'body'|'source_ids'|'unknowns'>>&{state?:'draft'|'recorded';receipt?:string};
type Provenance={actor_id:string;session_id:string|null;source:'owner_confirmed'|'session_reported';user_instruction:string};
type Source={id:string;kind:'ticket'|'execution'|'completion'|'closure'|'decision'|'reference';version:string};
type Retrospective=Omit<Input,'user_instruction'>&{id:string;etag:string;project_id:string;node_id:string|null;state:'draft'|'recorded';receipt:string;
 unknowns:string[];authorization_decision_id:string|null;sources:Source[];action_ticket_ids:string[];provenance:Provenance;
 revision:number;created_at:string;updated_at:string};
const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};
const query={...pageQuery,properties:{...pageQuery.properties,ticket_id:{type:'string',format:'uuid'},node_id:{type:'string',format:'uuid'}}};

export function registerRetrospectives(app:FastifyInstance,store:Store,clock:()=>number,h:ReturnType<typeof registerHierarchy>) {
 const {db,identity}=store;
 const now=()=>new Date(clock()).toISOString();
 const projectionTag=(id:string,revision:number,actions:number)=>'"retro-'+id+'-v'+revision+(actions?'-actions'+actions:'')+'"';
 function project(id:string,write=false) {
  const row=db.prepare('SELECT archived FROM projects WHERE id=? AND workspace_id=?').get(id,identity.workspace_id);
  if(!row)throw new CommandError(404,'NOT_FOUND');if(write&&row.archived)throw new CommandError(409,'ARCHIVED');
 }
 function find(id:string):Retrospective {
  const row=db.prepare('SELECT r.record FROM retrospectives r JOIN projects p ON p.id=r.project_id WHERE r.id=? AND p.workspace_id=?').get(id,identity.workspace_id);
  if(!row)throw new CommandError(404,'NOT_FOUND');const value=JSON.parse(String(row.record)) as Retrospective;
  const actionIds=db.prepare('SELECT ticket_id FROM retrospective_action_links WHERE retro_id=? ORDER BY id').all(id).map(link=>String(link.ticket_id));
  return {...value,action_ticket_ids:actionIds,etag:projectionTag(value.id,value.revision,actionIds.length)};
 }
 function scope(input:Pick<Input,'scope'|'ticket_id'|'node_id'>,projectId:string,write=false) {
  project(projectId,write);
  if(input.scope==='ticket'?!input.ticket_id||!!input.node_id:!!input.ticket_id)throw new CommandError(422,'INVALID_SCOPE');
  const cards=h.cards(projectId),nodes=h.nodes(projectId);
  const nodeChain=(id:string|null)=>{const seen=new Set<string>();while(id){if(seen.has(id))throw new CommandError(409,'DEPENDENCY_CYCLE');seen.add(id);const n=nodes.get(id);if(!n)throw new CommandError(404,'NOT_FOUND');if(write&&n.archived)throw new CommandError(409,'ARCHIVED');id=n.parent_id;}};
  if(input.ticket_id){const c=cards.get(input.ticket_id);if(!c)throw new CommandError(404,'NOT_FOUND');if(write&&!h.visibleCard(c,cards,nodes))throw new CommandError(409,'ARCHIVED');}
  if(input.node_id)nodeChain(input.node_id);
  const within=new Set<string>();
  for(const card of cards.values()){
   if(input.ticket_id){let c:typeof card|undefined=card;const seen=new Set<string>();while(c){if(seen.has(c.id))throw new CommandError(409,'DEPENDENCY_CYCLE');seen.add(c.id);if(c.id===input.ticket_id){within.add(card.id);break;}c=c.parent_ticket_id?cards.get(c.parent_ticket_id):undefined;}}
   else if(input.node_id){let id=card.node_id;const seen=new Set<string>();while(id){if(seen.has(id))throw new CommandError(409,'DEPENDENCY_CYCLE');seen.add(id);if(id===input.node_id){within.add(card.id);break;}const n=nodes.get(id);if(!n)throw new CommandError(404,'NOT_FOUND');id=n.parent_id;}}
   else within.add(card.id);
  }
  return {key:input.ticket_id?'ticket:'+input.ticket_id:input.node_id?'node:'+input.node_id:'board:root',within};
 }
 function sources(ids:string[],projectId:string,within:Set<string>,root:boolean):Source[] {
  return ids.map(id=>{
   const task=db.prepare('SELECT project_id,record FROM tickets WHERE id=?').get(id);
   if(task){if(task.project_id!==projectId||!within.has(id))throw new CommandError(404,'NOT_FOUND');const c=JSON.parse(String(task.record));return {id,kind:'ticket',version:c.etag};}
   for(const [table,kind] of [['executions','execution'],['completions','completion'],['parent_closures','closure'],['decisions','decision']] as const){
    const row=db.prepare('SELECT e.record,e.ticket_id,t.project_id FROM '+table+' e JOIN tickets t ON t.id=e.ticket_id WHERE e.id=?').get(id);
    if(row){if(row.project_id!==projectId||!within.has(String(row.ticket_id)))throw new CommandError(404,'NOT_FOUND');const value=JSON.parse(String(row.record));return {id,kind,version:value.etag??String(value.version??id)};}
   }
   const reference=db.prepare('SELECT project_id,record FROM project_references WHERE id=?').get(id);
   if(reference&&reference.project_id===projectId&&(root||db.prepare("SELECT object_id FROM reference_links WHERE reference_id=? AND kind='ticket'").all(id).some(row=>within.has(String(row.object_id))))){return {id,kind:'reference',version:JSON.parse(String(reference.record)).etag};}
   throw new CommandError(404,'NOT_FOUND');
  });
 }
 function provenance(instruction:string):Provenance {const actor=auditIdentity(store);return {actor_id:actor.actor_id,session_id:actor.session_id,source:actor.session_id?'session_reported':'owner_confirmed',user_instruction:instruction};}
 function nonempty(value:string,field:string){if(!value.trim())throw new CommandError(422,'VALIDATION_FAILED',{field});}
 function revise(value:Retrospective) {
  const at=now(),id=randomUUID();
  db.prepare('INSERT INTO retrospective_revisions VALUES (?,?,?,?,?,?)').run(id,value.id,value.revision,JSON.stringify(value),JSON.stringify(provenance(value.provenance.user_instruction)),at);
 }
 function read(reply:FastifyReply,run:()=>unknown){try{return run();}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message,error.details);throw error;}}
 const principal=(request:FastifyRequest)=>{const actor=agentActor(request);return actor?actor.id+':'+(actor.sessionId??'tool'):identity.owner_id;};
 app.get<{Params:{id:string};Querystring:{ticket_id?:string;node_id?:string}}>('/projects/:id/retrospectives',{
  schema:{params,querystring:query,response:{200:{$ref:'RetrospectiveListResponse#'}}},
 },async(request,reply)=>read(reply,()=>{
  const id=request.params.id,q=request.query;project(id);
  if(q.ticket_id&&q.node_id)throw new CommandError(422,'INVALID_SCOPE');
  if(q.ticket_id||q.node_id)scope({scope:q.ticket_id?'ticket':'board',ticket_id:q.ticket_id??null,node_id:q.node_id??null},id);
  const fields=['id','etag','project_id','ticket_id','node_id','scope','title','state','revision','created_at','updated_at'];
  const actionCount='(SELECT count(*) FROM retrospective_action_links l WHERE l.retro_id=retrospectives.id)';
  const projected="char(34)||'retro-'||id||'-v'||json_extract(record,'$.revision')||CASE WHEN "+actionCount+">0 THEN '-actions'||"+actionCount+" ELSE '' END||char(34)";
  const select='json_object('+fields.map(field=>"'"+field+"',"+(field==='etag'?projected:"json_extract(record,'$."+field+"')")).join(',')+') AS record';
  const items=db.prepare('SELECT '+select+' FROM retrospectives WHERE project_id=?'+(q.ticket_id?' AND ticket_id=?':q.node_id?' AND node_id=?':'')+' ORDER BY id')
   .all(id,...(q.ticket_id?[q.ticket_id]:q.node_id?[q.node_id]:[])).map(row=>JSON.parse(String(row.record)) as Retrospective);
  return stablePage(store,clock,request,'retrospectives:'+id+':'+principal(request)+':'+(q.ticket_id??q.node_id??'all'),items);
 }));
 app.get<{Params:{id:string}}>('/retrospectives/:id',{schema:{params,response:{200:{$ref:'RetrospectiveResponse#'}}}},async(request,reply)=>read(reply,()=>{
  const data=find(request.params.id);reply.header('ETag',data.etag);if(ifNoneMatch(request.headers['if-none-match'],data.etag))return reply.code(304).send();return {data,meta:{request_id:request.id}};
 }));
 app.get<{Params:{id:string}}>('/retrospectives/:id/revisions',{schema:{params,querystring:pageQuery,response:{200:{$ref:'RetrospectiveRevisionListResponse#'}}}},async(request,reply)=>read(reply,()=>{
  const r=find(request.params.id),items=db.prepare('SELECT * FROM retrospective_revisions WHERE retro_id=? ORDER BY revision').all(r.id).map(row=>({id:String(row.id),etag:'"retro-revision-'+row.id+'"',retro_id:r.id,revision:Number(row.revision),record:JSON.parse(String(row.record)),provenance:JSON.parse(String(row.provenance)),created_at:String(row.created_at)}));
  return stablePage(store,clock,request,'retrospective-revisions:'+r.id+':'+principal(request),items);
 }));
 app.get<{Params:{id:string;revision:string}}>('/retrospectives/:id/revisions/:revision',{schema:{params:{...params,required:['id','revision'],properties:{...params.properties,revision:{type:'string',pattern:'^[1-9][0-9]{0,8}$'}}},response:{200:{$ref:'RetrospectiveRevisionResponse#'}}}},async(request,reply)=>read(reply,()=>{
  const c=find(request.params.id),row=db.prepare('SELECT * FROM retrospective_revisions WHERE retro_id=? AND revision=?').get(c.id,Number(request.params.revision));if(!row)throw new CommandError(404,'NOT_FOUND');
  const data={id:String(row.id),etag:'"retro-revision-'+row.id+'"',retro_id:c.id,revision:Number(row.revision),record:JSON.parse(String(row.record)),provenance:JSON.parse(String(row.provenance)),created_at:String(row.created_at)};
  reply.header('ETag',data.etag);if(ifNoneMatch(request.headers['if-none-match'],data.etag))return reply.code(304).send();return {data,meta:{request_id:request.id}};
 }));
 app.post<{Params:{id:string};Body:Input}>('/projects/:id/retrospectives',{schema:{params,body:{$ref:'RetroCreate#'},response:{201:{$ref:'RetrospectiveResponse#'}}}},async(request,reply)=>command(store,request,reply,201,()=>{
  const input=request.body,projectId=request.params.id;nonempty(input.title,'title');nonempty(input.user_instruction,'user_instruction');for(const unknown of input.unknowns??[])nonempty(unknown,'unknowns');
  const selected=scope(input,projectId,true),existing=db.prepare("SELECT id FROM retrospectives WHERE project_id=? AND scope_key=? AND state='draft'").get(projectId,selected.key);
  if(existing)throw new CommandError(409,'RETROSPECTIVE_OPEN',{object_id:String(existing.id)});
  if(Number(db.prepare('SELECT count(*) n FROM retrospectives WHERE project_id=?').get(projectId)!.n)>=10000)throw new CommandError(422,'LIMIT_EXCEEDED');
  const id=randomUUID(),at=now(),value:Retrospective={...input,id,etag:'"retro-'+id+'-v1"',project_id:projectId,node_id:input.node_id??null,
   unknowns:input.unknowns??[],state:'draft',receipt:'',action_ticket_ids:[],authorization_decision_id:input.authorization_decision_id??null,
   sources:sources(input.source_ids,projectId,selected.within,selected.key==='board:root'),provenance:provenance(input.user_instruction),revision:1,created_at:at,updated_at:at};
  // The instruction is immutable provenance, rather than a mutable report field.
  delete (value as Partial<Input>).user_instruction;
  if(value.authorization_decision_id){const row=db.prepare('SELECT ticket_id,record FROM decisions WHERE id=?').get(value.authorization_decision_id);if(!row||!selected.within.has(String(row.ticket_id)))throw new CommandError(404,'NOT_FOUND');const decision=JSON.parse(String(row.record));if(decision.source&&decision.source!=='owner')throw new CommandError(403,'FORBIDDEN');}
  db.prepare('INSERT INTO retrospectives(id,project_id,ticket_id,node_id,scope_key,state,record) VALUES(?,?,?,?,?,?,?)').run(id,projectId,value.ticket_id,value.node_id,selected.key,value.state,JSON.stringify(value));revise(value);return value;
 }));
 app.patch<{Params:{id:string};Body:Patch}>('/retrospectives/:id',{schema:{params,body:{$ref:'RetroPatch#'},response:{200:{$ref:'RetrospectiveResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{
  const old=find(request.params.id),input=request.body;match(request,old.etag);const selected=scope(old,old.project_id,true);
  if(old.state!=='draft')throw new CommandError(409,'RETROSPECTIVE_RECORDED');
  const value={...old,...input,revision:old.revision+1,etag:projectionTag(old.id,old.revision+1,old.action_ticket_ids.length),updated_at:now()};
  nonempty(value.title,'title');for(const unknown of value.unknowns)nonempty(unknown,'unknowns');
  if(value.state==='recorded'&&!value.body.trim())nonempty(value.receipt,'receipt');
  if(input.source_ids)value.sources=sources(input.source_ids,old.project_id,selected.within,selected.key==='board:root');
  db.prepare('UPDATE retrospectives SET state=?,row_version=?,record=? WHERE id=?').run(value.state,value.revision,JSON.stringify(value),value.id);revise(value);return value;
 }));
}
