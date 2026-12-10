import {randomUUID} from 'node:crypto';
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Store} from './store.ts';
import {agentActor} from './agents.ts';
import {auditIdentity,command,CommandError,digest,match,reject,sameJSON} from './commands.ts';
import {contentHash} from './canonical.ts';
import {pageQuery,stablePage} from './page.ts';
import {ifNoneMatch} from './conditional.ts';
import {acceptedResult} from './accepted.ts';

type Classification='project_fact'|'recommendation'|'execution_rule'|'improvement';
type Target={kind:'instruction'|'spec'|'repository';document_id:string};
type Provenance={actor_id:string;session_id:string|null;source:'owner_confirmed'|'session_reported'};
type Input={retro_id:string;retro_revision:number;proposal_key:string;title:string;body:string;future_use:string;
 applicability:{module:string;change_type:string;version:string};evidence:string[];assumptions:string[];
 suggested_classification:Classification;change_type:'add'|'revise'|'merge'|'simplify'|'retire';replaces:{id:string;etag:string}[]};
type Review={decision:'approve'|'reject';classification:Classification|null;target:Target|null;receipt:string};
type Proof={kind:'publication'|'repository_report'|'completion';revision?:number;sha256?:string;excerpt?:string|null;receipt:string;commit?:string;path?:string;evidence?:string;ticket_id?:string;completion_id?:string|null;closure_id?:string|null};
type Implementation={status:string;target:Target|null;baseline_revision:number|null;baseline_sha256:string|null;revision:number|null;sha256:string|null;excerpt:string|null;receipt:string;
 actor_id:string|null;recorded_at:string|null;ticket_id:string|null;completion_id:string|null;closure_id:string|null;repository_report:{commit:string;path:string;evidence:string}|null};
export type Candidate=Omit<Input,'retro_id'|'retro_revision'>&{id:string;etag:string;project_id:string;source:{retro_id:string;revision:number;sha256:string};provenance:Provenance;
 superseded_by?:string|null;
 state:'proposed'|'approved'|'rejected'|'implemented'|'retired';approval:(Review&{actor_id:string;created_at:string})|null;implementation:Implementation;revision:number;created_at:string;updated_at:string};
const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};
const listQuery={...pageQuery,properties:{...pageQuery.properties,include_retired:{enum:['true','false'],type:'string'},retro_id:{type:'string',format:'uuid'}}};

export function registerCandidates(app:FastifyInstance,store:Store,clock:()=>number){
 const {db,identity}=store,now=()=>new Date(clock()).toISOString();
 const provenance=():Provenance=>{const actor=auditIdentity(store);return {actor_id:actor.actor_id,session_id:actor.session_id,source:actor.session_id?'session_reported':'owner_confirmed'};};
 const principal=(request:FastifyRequest)=>{const actor=agentActor(request);return actor?actor.id+':'+(actor.sessionId??'tool'):identity.owner_id;};
 function project(id:string,write=false){const row=db.prepare('SELECT * FROM projects WHERE id=? AND workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');if(write&&row.archived)throw new CommandError(409,'ARCHIVED');return row;}
 function find(id:string):Candidate {const row=db.prepare('SELECT c.record FROM knowledge_candidates c JOIN projects p ON p.id=c.project_id WHERE c.id=? AND p.workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');return JSON.parse(String(row.record));}
 function owner(request:FastifyRequest){if(agentActor(request)&&!agentActor(request)!.scopes?.includes('review:write'))throw new CommandError(403,'FORBIDDEN');}
 function nonempty(value:string,field:string){if(!value.trim())throw new CommandError(422,'VALIDATION_FAILED',{field});}
 function append(value:Candidate){db.prepare('INSERT INTO knowledge_candidate_revisions VALUES(?,?,?,?,?,?)').run(randomUUID(),value.id,value.revision,JSON.stringify(value),JSON.stringify(provenance()),now());}
 function save(value:Candidate){value.revision++;value.etag='"candidate-'+value.id+'-v'+value.revision+'"';value.updated_at=now();db.prepare('UPDATE knowledge_candidates SET state=?,row_version=?,record=? WHERE id=?').run(value.state,value.revision,JSON.stringify(value),value.id);append(value);return value;}
 function read(reply:FastifyReply,run:()=>unknown){try{return run();}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message,error.details);throw error;}}
 function publication(projectId:string,target:Target){
  const p=project(projectId,true);
  if(target.kind==='repository'){
   const repository=p.repository?JSON.parse(String(p.repository)):null;if(!repository||repository.id!==target.document_id)throw new CommandError(404,'NOT_FOUND');
   return {revision:Number(p.repository_revision),sha256:contentHash(repository),body:''};
  }
  let row:Record<string,unknown>|undefined;
  if(target.kind==='instruction'){
   if(target.document_id!==projectId)throw new CommandError(404,'NOT_FOUND');
   row=db.prepare('SELECT r.revision,r.body,r.sha256 FROM instructions i JOIN instruction_revisions r ON r.project_id=i.project_id AND r.revision=i.published_revision WHERE i.project_id=?').get(projectId);
  }else{
   const document=db.prepare('SELECT node_id,archived,published_revision FROM specs WHERE id=? AND project_id=?').get(target.document_id,projectId);
   if(!document)throw new CommandError(404,'NOT_FOUND');if(document.archived)throw new CommandError(409,'ARCHIVED');
   let node=document.node_id;const seen=new Set<string>();while(node){const id=String(node);if(seen.has(id))throw new CommandError(409,'DEPENDENCY_CYCLE');seen.add(id);const row=db.prepare('SELECT parent_id,archived FROM nodes WHERE id=? AND project_id=?').get(id,projectId);if(!row)throw new CommandError(404,'NOT_FOUND');if(row.archived)throw new CommandError(409,'ARCHIVED');node=row.parent_id;}
   row=db.prepare('SELECT revision,body,sha256 FROM spec_revisions WHERE document_id=? AND revision=?').get(target.document_id,document.published_revision??0);
  }
  if(!row)return {revision:0,sha256:null,body:''};
  if(digest(String(row.body))!==row.sha256)throw new CommandError(409,'CHECKSUM_MISMATCH');
  return {revision:Number(row.revision),sha256:String(row.sha256),body:String(row.body)};
 }
 function replacements(projectId:string,items:Candidate['replaces']){
  if(new Set(items.map(item=>item.id)).size!==items.length)throw new CommandError(422,'VALIDATION_FAILED',{field:'replaces'});
  return items.map(item=>{const old=find(item.id);if(old.project_id!==projectId)throw new CommandError(404,'NOT_FOUND');if(old.etag!==item.etag)throw new CommandError(412,'VERSION_MISMATCH');if(['retired','rejected'].includes(old.state))throw new CommandError(409,'CANDIDATE_CLOSED');return old;});
 }
 function emptyImplementation():Implementation{return {status:'not_approved',target:null,baseline_revision:null,baseline_sha256:null,revision:null,sha256:null,excerpt:null,receipt:'',actor_id:null,recorded_at:null,ticket_id:null,completion_id:null,closure_id:null,repository_report:null};}

 app.get<{Params:{id:string};Querystring:{include_retired?:string;retro_id?:string}}>('/projects/:id/knowledge-candidates',{schema:{params,querystring:listQuery,response:{200:{$ref:'CandidateListResponse#'}}}},async(request,reply)=>read(reply,()=>{
  const id=request.params.id,q=request.query;project(id);
  if(q.retro_id&&!db.prepare('SELECT id FROM retrospectives WHERE id=? AND project_id=?').get(q.retro_id,id))throw new CommandError(404,'NOT_FOUND');
  const fields=['id','etag','project_id','title','suggested_classification','change_type','source','state','revision','created_at','updated_at'];
  const selected='json_object('+fields.map(field=>"'"+field+"',json_extract(record,'$."+field+"')").join(',')+",'classification',json_extract(record,'$.approval.classification'),'implementation_status',json_extract(record,'$.implementation.status')) AS record";
  const items=db.prepare('SELECT '+selected+' FROM knowledge_candidates WHERE project_id=?'+(q.include_retired==='true'?'':" AND state<>'retired'")+(q.retro_id?' AND retro_id=?':'')+' ORDER BY id').all(id,...(q.retro_id?[q.retro_id]:[])).map(row=>JSON.parse(String(row.record)));
  return stablePage(store,clock,request,'candidates:'+id+':'+principal(request)+':'+(q.include_retired??'false')+':'+(q.retro_id??'all'),items);
 }));
 app.get<{Params:{id:string}}>('/knowledge-candidates/:id',{schema:{params,response:{200:{$ref:'CandidateResponse#'}}}},async(request,reply)=>read(reply,()=>{const data=find(request.params.id);reply.header('ETag',data.etag);if(ifNoneMatch(request.headers['if-none-match'],data.etag))return reply.code(304).send();return {data,meta:{request_id:request.id}};}));
 app.get<{Params:{id:string}}>('/knowledge-candidates/:id/action-result',{schema:{params,response:{200:{$ref:'CandidateActionResultResponse#'}}}},async(request,reply)=>read(reply,()=>{
  const c=find(request.params.id),ticketId=c.implementation.ticket_id;if(!ticketId)throw new CommandError(409,'ACTION_NOT_IMPLEMENTED');
  const accepted=acceptedResult(store,ticketId),data={ticket_id:ticketId,id:accepted.id,kind:accepted.kind,summary:accepted.summary,snapshot_id:accepted.snapshot_id,etag:'"action-result-'+contentHash({ticket_id:ticketId,id:accepted.id,snapshot_id:accepted.snapshot_id})+'"'};
  reply.header('ETag',data.etag);if(ifNoneMatch(request.headers['if-none-match'],data.etag))return reply.code(304).send();return {data,meta:{request_id:request.id}};
 }));
 app.get<{Params:{id:string}}>('/knowledge-candidates/:id/revisions',{schema:{params,querystring:pageQuery,response:{200:{$ref:'CandidateRevisionListResponse#'}}}},async(request,reply)=>read(reply,()=>{
  const c=find(request.params.id),items=db.prepare('SELECT * FROM knowledge_candidate_revisions WHERE candidate_id=? ORDER BY revision').all(c.id).map(row=>({id:String(row.id),etag:'"candidate-revision-'+row.id+'"',candidate_id:c.id,revision:Number(row.revision),record:JSON.parse(String(row.record)),provenance:JSON.parse(String(row.provenance)),created_at:String(row.created_at)}));
  return stablePage(store,clock,request,'candidate-revisions:'+c.id+':'+principal(request),items);
 }));
 app.post<{Params:{id:string};Body:Input}>('/projects/:id/knowledge-candidates',{schema:{params,body:{$ref:'CandidateCreate#'},response:{201:{$ref:'CandidateResponse#'}}}},async(request,reply)=>command(store,request,reply,201,()=>{
  const p=request.params.id,input=request.body;project(p,true);
  const report=db.prepare('SELECT v.record FROM retrospective_revisions v JOIN retrospectives r ON r.id=v.retro_id WHERE r.id=? AND r.project_id=? AND v.revision=?').get(input.retro_id,p,input.retro_revision);
  if(!report)throw new CommandError(404,'NOT_FOUND');const sourceRecord=JSON.parse(String(report.record));if(!sourceRecord.body.trim()&&!sourceRecord.receipt.trim())throw new CommandError(422,'SOURCE_EMPTY');
  for(const field of ['title','body','future_use'] as const)nonempty(input[field],field);for(const field of Object.keys(input.applicability) as (keyof Input['applicability'])[])nonempty(input.applicability[field],'applicability.'+field);
  for(const field of ['evidence','assumptions'] as const)for(const text of input[field])nonempty(text,field);
  if(input.change_type==='add'?input.replaces.length!==0:input.replaces.length===0)throw new CommandError(422,'VALIDATION_FAILED',{field:'replaces'});
  const hash=contentHash(input),prior=db.prepare('SELECT id,input_hash FROM knowledge_candidates WHERE retro_id=? AND proposal_key=?').get(input.retro_id,input.proposal_key);
  if(prior){if(prior.input_hash!==hash)throw new CommandError(409,'PROPOSAL_KEY_REUSED');return find(String(prior.id));}
  replacements(p,input.replaces);
  const {proposal_key:_,...meaning}=input,fingerprint=contentHash(meaning),duplicate=db.prepare("SELECT id FROM knowledge_candidates WHERE project_id=? AND fingerprint=? AND state IN ('proposed','approved','implemented')").get(p,fingerprint);
  if(duplicate)throw new CommandError(409,'CANDIDATE_DUPLICATE',{object_id:String(duplicate.id)});
  if(Number(db.prepare('SELECT count(*) n FROM knowledge_candidates WHERE project_id=?').get(p)!.n)>=10000)throw new CommandError(422,'LIMIT_EXCEEDED');
  const {retro_id,retro_revision,...proposal}=input,id=randomUUID(),at=now(),value:Candidate={...proposal,id,etag:'"candidate-'+id+'-v1"',project_id:p,source:{retro_id,revision:retro_revision,sha256:contentHash(sourceRecord)},provenance:provenance(),
   state:'proposed',approval:null,implementation:emptyImplementation(),revision:1,created_at:at,updated_at:at};
  db.prepare('INSERT INTO knowledge_candidates(id,project_id,retro_id,proposal_key,input_hash,fingerprint,state,record) VALUES(?,?,?,?,?,?,?,?)').run(id,p,retro_id,proposal.proposal_key,hash,fingerprint,value.state,JSON.stringify(value));append(value);return value;
 }));
 app.post<{Params:{id:string};Body:Review}>('/knowledge-candidates/:id/review',{schema:{params,body:{$ref:'CandidateReview#'},response:{200:{$ref:'CandidateResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{
  owner(request);const c=find(request.params.id),input=request.body;project(c.project_id,true);match(request,c.etag);nonempty(input.receipt,'receipt');if(c.state!=='proposed')throw new CommandError(409,'CANDIDATE_REVIEWED');
  if(input.decision==='reject'){if(input.classification!==null||input.target!==null)throw new CommandError(422,'VALIDATION_FAILED');c.state='rejected';}
  else{
   const prior=replacements(c.project_id,c.replaces);
   if(!input.classification)throw new CommandError(422,'VALIDATION_FAILED',{field:'classification'});
   if(input.classification==='improvement'){if(input.target||c.change_type!=='add')throw new CommandError(422,'VALIDATION_FAILED',{field:'target'});c.implementation={...emptyImplementation(),status:'pending'};}
   else{
    if(!input.target)throw new CommandError(422,'VALIDATION_FAILED',{field:'target'});
    if(input.target.kind==='repository'&&c.replaces.length)throw new CommandError(422,'REPOSITORY_REPLACEMENT_UNSUPPORTED');
    const baseline=publication(c.project_id,input.target);
    if(input.classification==='execution_rule'&&input.target.kind!=='instruction')throw new CommandError(422,'RULE_REQUIRES_INSTRUCTION');
    for(const old of prior)if(old.approval?.classification==='improvement'||old.approval?.target&&!sameJSON(old.approval.target,input.target))throw new CommandError(422,'REPLACEMENT_TARGET_MISMATCH');
    c.implementation={...emptyImplementation(),status:'pending',target:input.target,baseline_revision:baseline.revision,baseline_sha256:baseline.sha256};
   }
   c.state='approved';
  }
  c.approval={...input,actor_id:auditIdentity(store).actor_id,created_at:now()};return save(c);
 }));
 app.post<{Params:{id:string};Body:Proof}>('/knowledge-candidates/:id/implementation',{schema:{params,body:{$ref:'CandidateImplementation#'},response:{200:{$ref:'CandidateResponse#'}}}},async(request,reply)=>command(store,request,reply,200,()=>{
  owner(request);const c=find(request.params.id),input=request.body;project(c.project_id,true);match(request,c.etag);nonempty(input.receipt,'receipt');if(c.state!=='approved')throw new CommandError(409,'CANDIDATE_NOT_PENDING');
  if(input.kind==='completion'){
   if(c.approval?.classification!=='improvement'||!c.implementation.ticket_id||input.ticket_id!==c.implementation.ticket_id)throw new CommandError(409,'ACTION_NOT_IMPLEMENTED');
   const accepted=acceptedResult(store,c.implementation.ticket_id);
   if(accepted.kind==='completion'?input.completion_id!==accepted.id||input.closure_id!==null:input.closure_id!==accepted.id||input.completion_id!==null)throw new CommandError(409,'ACTION_NOT_IMPLEMENTED');
   c.state='implemented';c.implementation={...c.implementation,status:'applied_to_completion',completion_id:accepted.kind==='completion'?accepted.id:null,closure_id:accepted.kind==='closure'?accepted.id:null,receipt:input.receipt,actor_id:auditIdentity(store).actor_id,recorded_at:now()};return save(c);
  }
  const target=c.implementation.target;if(!target)throw new CommandError(409,'ACTION_NOT_IMPLEMENTED');
  const prior=replacements(c.project_id,c.replaces),current=publication(c.project_id,target);
  if(input.kind==='repository_report'){
   if(target.kind!=='repository'||!input.commit||!input.path?.trim()||!input.evidence?.trim()||c.replaces.length)throw new CommandError(422,'VALIDATION_FAILED');
   c.implementation={...c.implementation,status:'pending_external_verification',receipt:input.receipt,actor_id:auditIdentity(store).actor_id,recorded_at:now(),repository_report:{commit:input.commit,path:input.path,evidence:input.evidence}};
   return save(c);
  }
  if(input.kind!=='publication'||target.kind==='repository'||current.revision<=Number(c.implementation.baseline_revision)||input.revision!==current.revision||input.sha256!==current.sha256)throw new CommandError(409,'ORIGINAL_NOT_IMPLEMENTED');
  if(c.change_type==='retire'){if(input.excerpt!==null)throw new CommandError(422,'VALIDATION_FAILED',{field:'excerpt'});}
  else if(!input.excerpt?.trim()||!current.body.includes(input.excerpt))throw new CommandError(409,'ORIGINAL_NOT_IMPLEMENTED');
  for(const old of prior){const excerpt=old.implementation.excerpt;if(excerpt&&current.body.includes(excerpt))throw new CommandError(409,'OBSOLETE_ORIGINAL_REMAINS');}
  c.state='implemented';c.implementation={...c.implementation,status:c.change_type==='retire'?'retired_original':'applied_to_revision',revision:current.revision,sha256:current.sha256,excerpt:input.excerpt??null,receipt:input.receipt,actor_id:auditIdentity(store).actor_id,recorded_at:now()};
  for(const old of prior){old.state='retired';old.superseded_by=c.id;save(old);}
  return save(c);
 }));
 return {find,save,owner,project};
}
