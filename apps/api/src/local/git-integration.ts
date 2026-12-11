import {ticketSessions} from './ticket-sessions.ts';
import {execFileSync} from 'node:child_process';
import {realpathSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,isAbsolute} from 'node:path';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Store} from './store.ts';
import type {Card,registerHierarchy} from './hierarchy.ts';
import type {registerContext} from './context.ts';
import {agentActor} from './agents.ts';
import {command,CommandError,match,reject} from './commands.ts';
import {contentHash} from './canonical.ts';
import {ticketRepository,validBranch} from './branch-target.ts';

type TestEvidence={command:string;result:string;observed_at:string;evidence:string};
type Lease={id:string;etag:string;ticket_id:string;execution_id:string|null;snapshot_id:string;repository_id:string;configuration_revision:number;target_branch:string;target_before:string;result_commit:string;work_branch:string;merge_method:string;remote:string|null;repository_url:string;expires_at:number;tests:TestEvidence[];existing_merge_commit?:string};
const oid=/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/;
const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};
export function gitAt(cwd:string,...args:string[]){try{return execFileSync('git',['-c','core.hooksPath='+(process.platform==='win32'?'NUL':'/dev/null'),'-c','protocol.ext.allow=never','-c','submodule.recurse=false','-C',cwd,...args],{encoding:'utf8',windowsHide:true,timeout:20000,maxBuffer:1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}}).trim();}catch{throw new CommandError(409,'GIT_CHECK_FAILED');}}
function normalizedUrl(url:string){if(url.startsWith('file:')||isAbsolute(url)){try{const path=realpathSync(url.startsWith('file:')?fileURLToPath(url):url).replace(/\\/g,'/');return process.platform==='win32'?path.toLowerCase():path;}catch{throw new CommandError(409,'REPOSITORY_MISMATCH');}}return url.replace(/\/$/,'').replace(/\.git$/,'');}
function workingDirectory(store:Store,c:Card){
 const session=c.session_id?store.db.prepare('SELECT record FROM collaboration_sessions WHERE id=? AND project_id=? AND active=1').get(c.session_id,c.project_id):null;
 const binding=session?JSON.parse(String(session.record)):null;
 // External agents use the project's explicit directory authorization; managed sessions keep their own boundary.
 const grantId=binding?.directory_grant_id??(!session||binding.provider==='external'?store.db.prepare('SELECT directory_grant_id FROM projects WHERE id=?').get(c.project_id)?.directory_grant_id:null);
 const grant=grantId?store.db.prepare('SELECT canonical_root,access FROM directory_grants WHERE id=? AND revoked=0').get(grantId):null;
 if(!grant||grant.access!=='read_write')throw new CommandError(403,'DIRECTORY_DENIED');
 try{const root=realpathSync(String(grant.canonical_root));if(root.toLowerCase()!==String(grant.canonical_root).toLowerCase())throw Error();return root;}catch{throw new CommandError(403,'DIRECTORY_DENIED');}
}
function observe(store:Store,c:Card,repo:any){
 const cwd=workingDirectory(store,c),remoteNames=gitAt(cwd,'remote').split('\n').filter(Boolean);
 const remote=remoteNames.includes('origin')?'origin':remoteNames.length===1?remoteNames[0]!:null;
 if(remoteNames.length&&!remote)throw new CommandError(409,'REPOSITORY_MISMATCH');
 if(remote){const url=gitAt(cwd,'remote','get-url',remote);if(![repo.canonical_url,...repo.aliases??[]].some((x:string)=>normalizedUrl(x)===normalizedUrl(url)))throw new CommandError(409,'REPOSITORY_MISMATCH');gitAt(cwd,'fetch','--no-tags','--no-recurse-submodules',remote,'+refs/heads/'+repo.integration_branch+':refs/remotes/'+remote+'/'+repo.integration_branch);}
 else {if(!repo.canonical_url.startsWith('file:'))throw new CommandError(409,'REPOSITORY_MISMATCH');const configured=fileURLToPath(repo.canonical_url),common=(dir:string)=>realpathSync(resolve(dir,gitAt(dir,'rev-parse','--git-common-dir')));if(common(configured)!==common(cwd))throw new CommandError(409,'REPOSITORY_MISMATCH');}
 const ref=remote?'refs/remotes/'+remote+'/'+repo.integration_branch:'refs/heads/'+repo.integration_branch;
 const target=gitAt(cwd,'rev-parse','--verify',ref+'^{commit}');if(!oid.test(target))throw new CommandError(409,'GIT_CHECK_FAILED');
 return {cwd,remote,target,ref};
}
function verifyFirstParent(cwd:string,target:string,merge:string,firstParent:string){
 if(target===merge)return;
 const history=gitAt(cwd,'rev-list','--first-parent',target,'^'+firstParent);
 if(!history.split('\n').includes(merge))throw new CommandError(409,'TARGET_MOVED');
}
export function lastIntegration(store:Store,c:Card){
 const rows=store.db.prepare("SELECT action,payload FROM hierarchy_events WHERE object_id=? AND action IN ('integration.verified','integration.revoked') ORDER BY sequence DESC LIMIT 1").all(c.id);
 if(!rows.length||rows[0]!.action!=='integration.verified')return null;
 const payload=JSON.parse(String(rows[0]!.payload));if(!payload.receipt||contentHash(payload.receipt)!==payload.sha256)throw new CommandError(409,'CHECKSUM_MISMATCH');return payload.receipt;
}
export function verifiedIntegration(store:Store,c:Card,executionId:string|null,resultCommit:string|undefined,repository:any){
 const proof=lastIntegration(store,c);if(!proof||proof.execution_id!==executionId||resultCommit&&proof.result_commit!==resultCommit||!repository||proof.repository_id!==repository.id||proof.configuration_revision!==repository.configuration_revision||proof.target_branch!==repository.integration_branch)return false;
 const executionSession=executionId?store.db.prepare('SELECT session_id FROM executions WHERE id=? AND ticket_id=?').get(executionId,c.id)?.session_id:null;const observed=observe(store,executionSession?{...c,session_id:String(executionSession)}:c,repository);try{gitAt(observed.cwd,'merge-base','--is-ancestor',proof.verification.target_commit,observed.target);return true;}catch{return false;}
}
export function registerGitIntegration(app:FastifyInstance,store:Store,clock:()=>number,h:ReturnType<typeof registerHierarchy>,context:ReturnType<typeof registerContext>,onChanged?:(request:FastifyRequest,ticketId:string)=>void){
 const db=store.db;
 function authorize(request:any,c:Card){const actor=agentActor(request);if(actor){if(!actor.sessionId)throw new CommandError(403,'FORBIDDEN');ticketSessions(store).assertParticipant(c.id,actor.sessionId);const session=db.prepare('SELECT agent_id,active FROM collaboration_sessions WHERE id=? AND project_id=?').get(actor.sessionId,c.project_id);if(!session?.active||session.agent_id!==actor.id)throw new CommandError(403,'FORBIDDEN');}if(c.archived||db.prepare('SELECT archived FROM projects WHERE id=?').get(c.project_id)?.archived)throw new CommandError(409,'ARCHIVED');}
 app.post<{Params:{id:string};Body:{snapshot_id:string;result_commit:string;tests:TestEvidence[];merge_method?:'merge'|'squash'|'rebase';existing_merge_commit?:string}}>('/tickets/:id/integration/prepare',{schema:{params,body:{$ref:'IntegrationPrepareRequest#'}}},async(request,reply)=>command(store,request,reply,201,()=>{
  const c=h.cardById(request.params.id);match(request,c.etag);authorize(request,c);const existingMerge=request.body.existing_merge_commit;if(!['in_progress','todo'].includes(c.state)&&!(existingMerge&&c.state==='blocked'))throw new CommandError(409,'EXECUTION_ENDED');
  const actorSession=agentActor(request)?.sessionId;const activeRows=actorSession?db.prepare("SELECT id,record FROM executions WHERE ticket_id=? AND session_id=? AND state='active'").all(c.id,actorSession):db.prepare("SELECT id,record FROM executions WHERE ticket_id=? AND state='active'").all(c.id);if(activeRows.length>1)throw new CommandError(409,'EXECUTION_REQUIRED');const active=activeRows[0];if(!active&&!c.work_branch)throw new CommandError(409,'EXECUTION_ENDED');
  const input=request.body,content=context.assertCurrent(c,input.snapshot_id),repo=ticketRepository(store,c);if(!repo||c.type!=='code')throw new CommandError(422,'VALIDATION_FAILED');
  if(!input.tests.length||input.tests.some(t=>t.result!=='pass'||!t.command.trim()||!t.evidence.trim()||!Number.isFinite(Date.parse(t.observed_at))))throw new CommandError(422,'VALIDATION_FAILED',{field:'tests'});
  if(active){const e=JSON.parse(String(active.record)),snap=db.prepare('SELECT content FROM context_snapshots WHERE id=?').get(e.base_snapshot_id),pinned=snap?JSON.parse(String(snap.content)).repository:null;if(!pinned||pinned.id!==repo.id||pinned.integration_branch!==repo.integration_branch||pinned.configuration_revision!==repo.configuration_revision)throw new CommandError(409,'TARGET_CHANGED');if(!db.prepare('SELECT snapshot_id FROM execution_acks WHERE execution_id=? AND snapshot_id=?').get(String(active.id),input.snapshot_id))throw new CommandError(409,'CONTEXT_STALE');}
  else{const children=[...h.cards(c.project_id).values()].filter(child=>child.parent_ticket_id===c.id&&!child.archived&&child.state!=='cancelled');if(!children.length||children.some(child=>child.state!=='done'))throw new CommandError(409,'DEPENDENCY_NOT_DONE',{related_ids:children.filter(child=>child.state!=='done').map(child=>child.id)});}
  const observed=observe(store,actorSession?{...c,session_id:actorSession}:c,repo),result=input.result_commit;if(!oid.test(result)||gitAt(observed.cwd,'rev-parse','--verify',result+'^{commit}')!==result)throw new CommandError(422,'VALIDATION_FAILED',{field:'result_commit'});
  const work=active?JSON.parse(String(active.record)).workspace_report.branch:c.work_branch;if(!work||!validBranch(work)||work===repo.integration_branch)throw new CommandError(409,'WORK_BRANCH_REQUIRED');
  if(gitAt(observed.cwd,'rev-parse','--verify','refs/heads/'+work+'^{commit}')!==result||gitAt(observed.cwd,'status','--porcelain').length)throw new CommandError(409,'WORKSPACE_CHANGED');
  const mergeMethod=input.merge_method??repo.merge_method??'merge';
  if(repo.merge_method&&input.merge_method&&repo.merge_method!==input.merge_method)throw new CommandError(409,'MERGE_METHOD_MISMATCH');
  let targetBefore=observed.target;
  if(existingMerge){
   if(!active)throw new CommandError(409,'EXECUTION_REQUIRED');
   if(mergeMethod!=='merge')throw new CommandError(409,'MERGE_METHOD_MISMATCH');
   if(!oid.test(existingMerge))throw new CommandError(409,'TARGET_MOVED');
   const [first,second,...other]=gitAt(observed.cwd,'rev-list','--parents','-n','1',existingMerge).split(' ').slice(1);
   if(!first||second!==result||other.length)throw new CommandError(409,'MERGE_METHOD_MISMATCH');
   verifyFirstParent(observed.cwd,observed.target,existingMerge,first);
   targetBefore=first;
  }
  try{gitAt(observed.cwd,'merge-base','--is-ancestor',targetBefore,result);}catch{throw new CommandError(409,'TARGET_MOVED');}
  const key=contentHash([normalizedUrl(repo.canonical_url),repo.integration_branch]);db.prepare('DELETE FROM merge_leases WHERE expires_at<=?').run(clock());
  const existing=db.prepare('SELECT ticket_id FROM merge_leases WHERE target_key=?').get(key);if(existing&&existing.ticket_id!==c.id)throw new CommandError(409,'MERGE_BUSY');
  const id=randomUUID(),lease:Lease={id,etag:'"integration-'+id+'"',ticket_id:c.id,execution_id:active?String(active.id):null,snapshot_id:input.snapshot_id,repository_id:repo.id,configuration_revision:repo.configuration_revision,target_branch:repo.integration_branch,target_before:targetBefore,result_commit:result,work_branch:work,merge_method:mergeMethod,remote:observed.remote,repository_url:repo.canonical_url,expires_at:clock()+10*60*1000,tests:input.tests,...(existingMerge?{existing_merge_commit:existingMerge}:{})};
  db.prepare('INSERT INTO merge_leases(target_key,id,ticket_id,expires_at,record) VALUES(?,?,?,?,?) ON CONFLICT(target_key) DO UPDATE SET id=excluded.id,ticket_id=excluded.ticket_id,expires_at=excluded.expires_at,record=excluded.record').run(key,id,c.id,lease.expires_at,JSON.stringify(lease));h.audit(c.project_id,c.id,'integration.prepared',{lease_id:id,target_branch:lease.target_branch,target_before:lease.target_before,result_commit:result});return lease;
 }));
 app.post<{Params:{id:string};Body:{lease_id:string;merge_commit:string}}>('/tickets/:id/integration/verify',{schema:{params,body:{$ref:'IntegrationVerifyRequest#'}}},async(request,reply)=>command(store,request,reply,201,()=>{
  const c=h.cardById(request.params.id);match(request,c.etag);authorize(request,c);const row=db.prepare('SELECT record FROM merge_leases WHERE id=? AND ticket_id=? AND expires_at>?').get(request.body.lease_id,c.id,clock());if(!row)throw new CommandError(409,'MERGE_LEASE_EXPIRED');const lease=JSON.parse(String(row.record)) as Lease;const actorSession=agentActor(request)?.sessionId;if(actorSession&&lease.execution_id&&db.prepare('SELECT session_id FROM executions WHERE id=?').get(lease.execution_id)?.session_id!==actorSession)throw new CommandError(403,'FORBIDDEN');
  const repo=context.assertCurrent(c,lease.snapshot_id).repository;if(!repo||repo.id!==lease.repository_id||repo.integration_branch!==lease.target_branch||repo.configuration_revision!==lease.configuration_revision)throw new CommandError(409,'CONTEXT_STALE');
  const observed=observe(store,actorSession?{...c,session_id:actorSession}:c,repo),merge=request.body.merge_commit;if(!oid.test(merge)||merge!==(lease.existing_merge_commit??observed.target))throw new CommandError(409,'TARGET_MOVED');
  if(lease.existing_merge_commit)verifyFirstParent(observed.cwd,observed.target,merge,lease.target_before);
  const parents=gitAt(observed.cwd,'rev-list','--parents','-n','1',merge).split(' ').slice(1);if(lease.merge_method!=='rebase'&&parents[0]!==lease.target_before)throw new CommandError(409,'TARGET_MOVED');if(lease.merge_method==='rebase'){try{gitAt(observed.cwd,'merge-base','--is-ancestor',lease.target_before,merge);}catch{throw new CommandError(409,'TARGET_MOVED');}if(gitAt(observed.cwd,'rev-list','--merges',lease.target_before+'..'+merge))throw new CommandError(409,'MERGE_METHOD_MISMATCH');}
  if(lease.merge_method==='merge'){if(parents.length!==2||parents[1]!==lease.result_commit)throw new CommandError(409,'MERGE_METHOD_MISMATCH');try{gitAt(observed.cwd,'merge-base','--is-ancestor',lease.result_commit,merge);}catch{throw new CommandError(409,'MERGE_NOT_VERIFIED');}}
  else if(gitAt(observed.cwd,'rev-parse',merge+'^{tree}')!==gitAt(observed.cwd,'rev-parse',lease.result_commit+'^{tree}'))throw new CommandError(409,'MERGE_NOT_VERIFIED');
  const id=randomUUID(),receipt={id,etag:'"integration-'+id+'"',ticket_id:c.id,execution_id:lease.execution_id,snapshot_id:lease.snapshot_id,repository_id:lease.repository_id,configuration_revision:lease.configuration_revision,target_branch:lease.target_branch,result_commit:lease.result_commit,merge_method:lease.merge_method,tests:lease.tests,created_at:new Date(clock()).toISOString(),verification:{target_before:lease.target_before,target_commit:merge,remote:observed.remote,source:'git_verified'}};
  h.audit(c.project_id,c.id,'integration.verified',{receipt,sha256:contentHash(receipt)});db.prepare('DELETE FROM merge_leases WHERE id=?').run(lease.id);onChanged?.(request,c.id);return receipt;
 }));
 app.post<{Params:{id:string};Body:{receipt_id:string;confirm_invalidated:true;reason:string;evidence:string}}>('/tickets/:id/integration/revoke',{schema:{params,body:{$ref:'IntegrationRevokeRequest#'}}},async(request,reply)=>command(store,request,reply,200,()=>{
  const c=h.cardById(request.params.id);match(request,c.etag);authorize(request,c);const prior=lastIntegration(store,c);if(!prior||prior.id!==request.body.receipt_id)throw new CommandError(409,'CONTEXT_STALE');
  if(!request.body.reason.trim()||!request.body.evidence.trim())throw new CommandError(422,'VALIDATION_FAILED');
  h.audit(c.project_id,c.id,'integration.revoked',{receipt_id:prior.id,confirm_invalidated:true,reason:request.body.reason,evidence:request.body.evidence});
  if(c.state==='done'){c.state='todo';c.board_column='todo';c.closure_valid=false;c.attention={kind:'context_changed',summary:request.body.reason};c.row_version++;h.save(c);const all=h.cards(c.project_id);h.invalidate(c.parent_ticket_id,all);for(const d of all.values())if(d.definition.depends_on_ids.includes(c.id)){d.attention={kind:'context_changed',summary:'Dependency integration revoked; review required.'};d.row_version++;h.save(d);h.audit(d.project_id,d.id,'dependency.changed',{dependency_id:c.id,reason:'integration_revoked'});}}
  db.prepare('DELETE FROM merge_leases WHERE ticket_id=?').run(c.id);return c;
 }));
 function prRecords(c:Card){return db.prepare("SELECT payload FROM hierarchy_events WHERE object_id=? AND action='pull_request.updated' ORDER BY sequence").all(c.id).map(row=>{const p=JSON.parse(String(row.payload));if(contentHash(p.record)!==p.sha256)throw new CommandError(409,'CHECKSUM_MISMATCH');return p.record;});}
 app.get<{Params:{id:string}}>('/tickets/:id/pull-requests',{schema:{params}},async(request,reply)=>{try{return {data:prRecords(h.cardById(request.params.id)),meta:{request_id:request.id}};}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}});
 app.post<{Params:{id:string};Body:{expected_latest_id:string|null;url:string;state:string;summary:string;tests:TestEvidence[];remaining:string[]}}>('/tickets/:id/pull-request',{schema:{params,body:{$ref:'PullRequestUpdate#'}}},async(request,reply)=>command(store,request,reply,201,()=>{
  const c=h.cardById(request.params.id);match(request,c.etag);authorize(request,c);const prior=prRecords(c).at(-1);if((prior?.id??null)!==request.body.expected_latest_id)throw new CommandError(412,'VERSION_MISMATCH');
  let url:URL;try{url=new URL(request.body.url);}catch{throw new CommandError(422,'VALIDATION_FAILED',{field:'url'});}if(url.protocol!=='https:'||url.username||url.password||!request.body.summary.trim()||request.body.tests.some(t=>!t.command.trim()||!t.evidence.trim()))throw new CommandError(422,'VALIDATION_FAILED');
  const id=randomUUID(),record={...request.body,id,etag:'"pr-'+id+'"',ticket_id:c.id,created_at:new Date(clock()).toISOString()};h.audit(c.project_id,c.id,'pull_request.updated',{record,sha256:contentHash(record)});return record;
 }));
 app.get<{Params:{id:string}}>('/tickets/:id/integration',{schema:{params}},async(request,reply)=>{try{const c=h.cardById(request.params.id);return {data:{target:ticketRepository(store,c),receipt:lastIntegration(store,c),prepared:(()=>{const row=db.prepare('SELECT record FROM merge_leases WHERE ticket_id=? AND expires_at>?').get(c.id,clock());return row?JSON.parse(String(row.record)):null;})()},meta:{request_id:request.id}};}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}});
}
