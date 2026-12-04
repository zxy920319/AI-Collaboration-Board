import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {candidateSchemas} from '../src/local/candidate-schema.ts';
import {localFixture} from './local-fixture.ts';
import {migrate,migrations} from '../src/local/store.ts';

async function fixture(t:any){
 const f=await localFixture(t),project=(await f.write('POST','/projects',{name:'Useful improvements',key:'IMPROVE',default_ticket_type:'general'})).json().data;
 async function publish(body:string){let i=(await f.read('/projects/'+project.id+'/instruction')).json().data;i=(await f.write('PATCH','/projects/'+project.id+'/instruction',{body},i.etag)).json().data;const r=await f.write('POST','/projects/'+project.id+'/instruction/publish',{change_note:'Explicit owner publication'},i.etag);assert.equal(r.statusCode,200,r.body);return r.json().data;}
 await publish('Original owner instruction');
 const task=(await f.write('POST','/projects/'+project.id+'/tickets',{title:'Original work',type:'general',definition:{description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})).json().data;
 const retro=(await f.write('POST','/projects/'+project.id+'/retrospectives',{scope:'ticket',ticket_id:task.id,title:'Specific review',body:'Observed repeated failure; proposed a useful improvement.',source_ids:[task.id],user_instruction:'User explicitly requested this review'})).json().data;
 const path='/projects/'+project.id+'/knowledge-candidates';
 const input={retro_id:retro.id,retro_revision:retro.revision,proposal_key:'precise-rule-v1',title:'Repeatable original verification',body:'Verify the exact affected original before reporting success.',future_use:'Avoid repeating a stale API assumption in subsequent interface changes.',applicability:{module:'API',change_type:'interface change',version:'Current project'},evidence:['Original work and its observed review'],assumptions:['No real provider execution was observed'],suggested_classification:'execution_rule',change_type:'add',replaces:[]};
 async function propose(extra:object={}){const r=await f.write('POST',path,{...input,...extra});assert.equal(r.statusCode,201,r.body);return r.json().data;}
 const target={kind:'instruction',document_id:project.id};
 async function approve(candidate:any,extra:object={}){const r=await f.write('POST','/knowledge-candidates/'+candidate.id+'/review',{decision:'approve',classification:'execution_rule',target,receipt:'Owner reviewed source, scope and uncertainty',...extra},candidate.etag);assert.equal(r.statusCode,200,r.body);return r.json().data;}
 return {...f,project,task,retro,path,input,target,publish,propose,approve};
}

test('proposals capture one immutable report revision and original-key/dedup identity without changing current context',async t=>{
 const f=await fixture(t);let task=(await f.read('/tickets/'+f.task.id)).json().data;task=(await f.write('POST','/tickets/'+task.id+'/transition',{action:'prepare'},task.etag)).json().data;
 const context=(await f.read('/tickets/'+task.id+'/context')).json().data,key=randomUUID();
 const created=await f.write('POST',f.path,f.input,undefined,key);assert.equal(created.statusCode,201,created.body);const candidate=created.json().data;
 assert.equal(candidate.state,'proposed');assert.equal(candidate.source.retro_id,f.retro.id);assert.equal(candidate.source.revision,1);assert.match(candidate.source.sha256,/^[a-f0-9]{64}$/);
 assert.equal((await f.write('POST',f.path,f.input,undefined,key)).json().data.id,candidate.id);
 const duplicate=await f.write('POST',f.path,{...f.input,proposal_key:'another-key'});assert.equal(duplicate.statusCode,409,duplicate.body);assert.equal(duplicate.json().error.code,'CANDIDATE_DUPLICATE');
 const changed=await f.write('POST',f.path,{...f.input,body:'Changed original key payload'},undefined,key);assert.equal(changed.statusCode,409,changed.body);
 await f.write('PATCH','/retrospectives/'+f.retro.id,{body:'New report wording'},f.retro.etag);
 const origin=await f.read('/retrospectives/'+f.retro.id+'/revisions/1');assert.equal(origin.statusCode,200,origin.body);assert.equal(origin.json().data.record.body,f.retro.body);
 assert.equal((await f.read('/knowledge-candidates/'+candidate.id)).json().data.source.sha256,candidate.source.sha256);
 assert.deepEqual((await f.read('/tickets/'+task.id+'/context')).json().data,context);
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM provider_effects').get()!.n,0);
});

test('owner classification approval remains pending and cannot claim an unpublished, old or unrelated original as implementation',async t=>{
 const f=await fixture(t),candidate=await f.propose(),approved=await f.approve(candidate);assert.equal(approved.state,'approved');assert.equal(approved.implementation.status,'pending');
 let instruction=(await f.read('/projects/'+f.project.id+'/instruction')).json().data;const baseline=instruction.published;
 const apply=(value:object)=>f.write('POST','/knowledge-candidates/'+candidate.id+'/implementation',{kind:'publication',revision:baseline.revision,sha256:baseline.sha256,excerpt:'Original owner instruction',receipt:'Owner checked the exact original',...value},approved.etag);
 assert.equal((await apply({})).statusCode,409);
 instruction=(await f.write('PATCH','/projects/'+f.project.id+'/instruction',{body:f.input.body},instruction.etag)).json().data;
 assert.equal((await apply({revision:baseline.revision+1,excerpt:f.input.body})).statusCode,409,'raw unpublished draft must not count');
 const published=await f.publish(f.input.body);
 assert.equal((await apply({revision:published.revision,sha256:'f'.repeat(64),excerpt:f.input.body})).statusCode,409);
 const implemented=await apply({revision:published.revision,sha256:published.sha256,excerpt:f.input.body});assert.equal(implemented.statusCode,200,implemented.body);
 assert.equal(implemented.json().data.state,'implemented');assert.equal(implemented.json().data.implementation.status,'applied_to_revision');
 assert.equal((await f.read('/projects/'+f.project.id+'/instruction')).json().data.published.body,f.input.body,'candidate proof never rewrites the published original');
});

test('revision and retirement retire prior guidance only after the actual current published original has removed it',async t=>{
 const f=await fixture(t),old=await f.approve(await f.propose()),pub=await f.publish(f.input.body);
 const applied=(await f.write('POST','/knowledge-candidates/'+old.id+'/implementation',{kind:'publication',revision:pub.revision,sha256:pub.sha256,excerpt:f.input.body,receipt:'Exact owner publication'},old.etag)).json().data;assert.equal(applied.state,'implemented');
 const withdrawal=await f.propose({proposal_key:'retire-obsolete',title:'Withdraw outdated recommendation',body:'This previous requirement is no longer applicable.',future_use:'Prevent repeated obsolete guidance',change_type:'retire',replaces:[{id:applied.id,etag:applied.etag}]});
 const approved=await f.approve(withdrawal),endpoint='/knowledge-candidates/'+approved.id+'/implementation';
 const still=await f.publish('New introduction\n'+f.input.body);
 assert.equal((await f.write('POST',endpoint,{kind:'publication',revision:still.revision,sha256:still.sha256,excerpt:null,receipt:'Attempt retirement'},approved.etag)).statusCode,409);
 assert.equal((await f.read('/knowledge-candidates/'+old.id)).json().data.state,'implemented');
 const removed=await f.publish('Current owner instruction; outdated requirement removed');
 const receipt='x'.repeat(4000);
 const result=await f.write('POST',endpoint,{kind:'publication',revision:removed.revision,sha256:removed.sha256,excerpt:null,receipt},approved.etag);assert.equal(result.statusCode,200,result.body);
 const retired=(await f.read('/knowledge-candidates/'+old.id)).json().data;assert.equal(retired.state,'retired');
 assert.ok(retired.implementation.receipt.length<=4000);assert.equal(retired.superseded_by,approved.id);
 assert.equal((await f.read('/knowledge-candidates/'+approved.id)).json().data.implementation.receipt,receipt,'retirement receipt belongs to the superseding proof; the prior implementation proof is preserved');
 const history=(await f.read('/knowledge-candidates/'+old.id+'/revisions')).json().data;assert.ok(history.some((revision:any)=>revision.record.state==='implemented'));
 assert.throws(()=>f.store.db.prepare('DELETE FROM knowledge_candidate_revisions WHERE candidate_id=?').run(old.id));
 assert.ok(!(await f.read(f.path)).json().data.some((c:any)=>c.id===old.id));
 assert.ok((await f.read(f.path+'?include_retired=true')).json().data.some((c:any)=>c.id===old.id));
});

test('foreign report/target/replacement and stale replacement ETags fail atomically without leaking other projects',async t=>{
 const f=await fixture(t),other=(await f.write('POST','/projects',{name:'Other',key:'OTHER',default_ticket_type:'general'})).json().data;
 const foreign=await f.write('POST','/projects/'+other.id+'/knowledge-candidates',f.input);assert.equal(foreign.statusCode,404,foreign.body);
 const c=await f.propose();const review=await f.write('POST','/knowledge-candidates/'+c.id+'/review',{decision:'approve',classification:'execution_rule',target:{kind:'instruction',document_id:other.id},receipt:'Wrong project'},c.etag);assert.equal(review.statusCode,404,review.body);
 const bad=await f.write('POST',f.path,{...f.input,proposal_key:'bad-source-revision',retro_revision:999});assert.equal(bad.statusCode,404,bad.body);
 const stale=await f.write('POST',f.path,{...f.input,proposal_key:'stale-replacement',change_type:'revise',replaces:[{id:c.id,etag:'"stale"'}]});assert.equal(stale.statusCode,412,stale.body);
 assert.equal((await f.read('/knowledge-candidates/'+c.id)).json().data.state,'proposed');
});

test('stale predecessor versions cannot prevent logical replay or owner rejection of an existing proposal',async t=>{
 const f=await fixture(t),old=await f.propose(),input={...f.input,proposal_key:'replacement-before-review',body:'A refined change',change_type:'revise',replaces:[{id:old.id,etag:old.etag}]};
 const created=await f.write('POST',f.path,input);assert.equal(created.statusCode,201,created.body);const replacement=created.json().data;
 await f.approve(old);
 const replay=await f.write('POST',f.path,input);assert.equal(replay.statusCode,201,replay.body);assert.equal(replay.json().data.id,replacement.id);
 const reject=await f.write('POST','/knowledge-candidates/'+replacement.id+'/review',{decision:'reject',classification:null,target:null,receipt:'Predecessor changed; close this obsolete proposal'},replacement.etag);assert.equal(reject.statusCode,200,reject.body);assert.equal(reject.json().data.state,'rejected');
});

test('unsupported repository replacement is rejected before approval and remains rejectable',async t=>{
 const f=await fixture(t);let p=(await f.read('/projects/'+f.project.id)).json().data;p=(await f.write('PATCH','/projects/'+p.id,{repository:{canonical_url:'https://example.invalid/repository',integration_branch:'main'}},p.etag)).json().data;
 const target={kind:'repository',document_id:p.repository.id},old=await f.approve(await f.propose({suggested_classification:'recommendation'}),{classification:'recommendation',target});
 const replacement=await f.propose({proposal_key:'repository-replacement',body:'Refine repository guidance',change_type:'revise',replaces:[{id:old.id,etag:old.etag}]});
 const blocked=await f.write('POST','/knowledge-candidates/'+replacement.id+'/review',{decision:'approve',classification:'recommendation',target,receipt:'Unsupported combination'},replacement.etag);assert.equal(blocked.statusCode,422,blocked.body);assert.equal(blocked.json().error.code,'REPOSITORY_REPLACEMENT_UNSUPPORTED');
 assert.equal((await f.read('/knowledge-candidates/'+replacement.id)).json().data.state,'proposed');
 assert.equal((await f.write('POST','/knowledge-candidates/'+replacement.id+'/review',{decision:'reject',classification:null,target:null,receipt:'Decline unsupported implementation path'},replacement.etag)).statusCode,200);
});

test('session can propose within current grants but owner cookie never permits self-approval or publication proof',async t=>{
 const f=await fixture(t),agent=(await f.write('POST','/agents',{name:'Proposer'})).json().data;
 const token=(await f.write('POST','/agents/'+agent.id+'/tokens',{project_grants:[{project_id:f.project.id,scopes:['read','plan:write']}]})).json().data;
 const session=(await f.write('POST','/projects/'+f.project.id+'/sessions',{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
 const credential=(await f.write('POST','/sessions/'+session.id+'/credentials',{token_id:token.id})).json().data;
 const send=(path:string,body:object,etag?:string)=>f.app.inject({method:'POST',url:'/api/v1'+path,headers:{...f.headers,authorization:'Bearer '+credential.token_secret,'x-planning-reason':encodeURIComponent('Explicit user requested useful proposal'),'idempotency-key':randomUUID(),...(etag?{'if-match':etag}:{})},payload:body});
 const proposed=await send(f.path,f.input);assert.equal(proposed.statusCode,201,proposed.body);const candidate=proposed.json().data;assert.equal(candidate.provenance.source,'session_reported');
 assert.equal((await send('/knowledge-candidates/'+candidate.id+'/review',{decision:'approve',classification:'execution_rule',target:f.target,receipt:'Self approve'},candidate.etag)).statusCode,403);
 const approved=await f.approve(candidate);
 assert.equal((await send('/knowledge-candidates/'+candidate.id+'/implementation',{kind:'publication',revision:1,sha256:'a'.repeat(64),excerpt:f.input.body,receipt:'Self apply'},approved.etag)).statusCode,403);
 assert.equal((await f.read('/knowledge-candidates/'+candidate.id)).json().data.state,'approved');
});

test('proposal requires combined current read and plan:write grants even when source IDs and an owner cookie are known',async t=>{
 const f=await fixture(t),agent=(await f.write('POST','/agents',{name:'Scoped proposer'})).json().data;
 for(const scopes of [['plan:write'],['read'],['read','plan:write']]){
  const token=(await f.write('POST','/agents/'+agent.id+'/tokens',{project_grants:[{project_id:f.project.id,scopes}]})).json().data;
  const session=(await f.write('POST','/projects/'+f.project.id+'/sessions',{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
  const credential=(await f.write('POST','/sessions/'+session.id+'/credentials',{token_id:token.id})).json().data;
  const send=(extra:object={})=>f.app.inject({method:'POST',url:'/api/v1'+f.path,headers:{...f.headers,authorization:'Bearer '+credential.token_secret,'x-planning-reason':encodeURIComponent('Explicit requested proposal'),'idempotency-key':randomUUID()},payload:{...f.input,...extra}});
  const result=await send();assert.equal(result.statusCode,scopes.length===2?201:403,result.body);
  const retro=await f.app.inject({method:'POST',url:'/api/v1/projects/'+f.project.id+'/retrospectives',headers:{...f.headers,authorization:'Bearer '+credential.token_secret,'x-planning-reason':encodeURIComponent('Explicit user requested a board review'),'idempotency-key':randomUUID()},payload:{scope:'board',ticket_id:null,title:'Root review',body:'Explicit findings',source_ids:[],user_instruction:'Explicit current request'}});
  assert.equal(retro.statusCode,scopes.length===2?201:403,retro.body);
  if(scopes.length===2){f.store.db.prepare('UPDATE token_grants SET scopes=? WHERE token_id=? AND project_id=?').run(JSON.stringify(['plan:write']),token.id,f.project.id);
   const removed=await send({proposal_key:'after-read-removal',body:'Different useful change'});assert.equal(removed.statusCode,403,removed.body);
  }
 }
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM knowledge_candidates').get()!.n,1);
});

test('facts and suggestions retain owner-selected classification and never automatically become execution rules',async t=>{
 const f=await fixture(t),c=await f.propose({suggested_classification:'recommendation'}),approved=await f.approve(c,{classification:'project_fact'});
 assert.equal(approved.approval.classification,'project_fact');assert.equal(approved.implementation.status,'pending');
 const indexed=(await f.read(f.path)).json().data.find((item:any)=>item.id===c.id);assert.equal(indexed.classification,'project_fact');assert.equal(indexed.implementation_status,'pending');
 const rejected=await f.propose({proposal_key:'not-useful',body:'A different suggestion',future_use:'Specific future scenario'});
 const receipt=await f.write('POST','/knowledge-candidates/'+rejected.id+'/review',{decision:'reject',classification:null,target:null,receipt:'Existing original already covers it'},rejected.etag);assert.equal(receipt.statusCode,200,receipt.body);assert.equal(receipt.json().data.state,'rejected');
 assert.equal((await f.read('/projects/'+f.project.id+'/instruction')).json().data.published.body,'Original owner instruction');
});

test('Spec implementation requires its current visible publication and rule approval cannot use a Spec as an instruction shortcut',async t=>{
 const f=await fixture(t),node=(await f.write('POST','/projects/'+f.project.id+'/nodes',{title:'Spec scope'})).json().data;
 let spec=(await f.write('POST','/projects/'+f.project.id+'/specs',{title:'Affected Spec',body:'Original Spec',node_id:node.id})).json().data;
 await f.write('POST','/specs/'+spec.id+'/publish',{change_note:'Original'},spec.etag);
 const c=await f.propose({suggested_classification:'recommendation'}),target={kind:'spec',document_id:spec.id};
 const blocked=await f.write('POST','/knowledge-candidates/'+c.id+'/review',{decision:'approve',classification:'execution_rule',target,receipt:'Wrong authority'},c.etag);assert.equal(blocked.statusCode,422,blocked.body);
 const approved=await f.approve(c,{classification:'recommendation',target});
 spec=(await f.read('/specs/'+spec.id)).json().data;spec=(await f.write('PATCH','/specs/'+spec.id,{body:f.input.body},spec.etag)).json().data;
 const pub=(await f.write('POST','/specs/'+spec.id+'/publish',{change_note:'Owner accepted recommendation'},spec.etag)).json().data;
 const proof={kind:'publication',revision:pub.revision,sha256:pub.sha256,excerpt:f.input.body,receipt:'Current owner-reviewed Spec original'};
 const latest=await f.write('POST','/knowledge-candidates/'+c.id+'/implementation',proof,approved.etag);assert.equal(latest.statusCode,200,latest.body);
 const another=await f.propose({proposal_key:'hidden-spec',body:'Another recommendation',suggested_classification:'recommendation'}),pending=await f.approve(another,{classification:'recommendation',target});
 spec=(await f.read('/specs/'+spec.id)).json().data;spec=(await f.write('PATCH','/specs/'+spec.id,{body:'Another recommendation'},spec.etag)).json().data;
 const newer=(await f.write('POST','/specs/'+spec.id+'/publish',{change_note:'Another explicit publication'},spec.etag)).json().data;
 await f.write('PATCH','/nodes/'+node.id,{archived:true},node.etag);
 const hidden=await f.write('POST','/knowledge-candidates/'+another.id+'/implementation',{...proof,revision:newer.revision,sha256:newer.sha256,excerpt:'Another recommendation'},pending.etag);assert.equal(hidden.statusCode,409,hidden.body);assert.equal(hidden.json().error.code,'ARCHIVED');
});

test('repository change receipts remain owner-reported pending external verification and never assert a current published rule',async t=>{
 const f=await fixture(t);let p=(await f.read('/projects/'+f.project.id)).json().data;
 p=(await f.write('PATCH','/projects/'+p.id,{repository:{canonical_url:'https://example.invalid/fixture/repository',integration_branch:'main'}},p.etag)).json().data;
 const c=await f.propose({suggested_classification:'recommendation'}),approved=await f.approve(c,{classification:'recommendation',target:{kind:'repository',document_id:p.repository.id}});
 const response=await f.write('POST','/knowledge-candidates/'+c.id+'/implementation',{kind:'repository_report',commit:'a'.repeat(40),path:'docs/affected-original.md',evidence:'Owner reports this exact commit/path; no native repository verification claimed.',receipt:'Reported external original update'},approved.etag);
 assert.equal(response.statusCode,200,response.body);assert.equal(response.json().data.state,'approved');assert.equal(response.json().data.implementation.status,'pending_external_verification');
 assert.equal((await f.read('/projects/'+p.id+'/instruction')).json().data.published.body,'Original owner instruction');
});

test('candidate migration26 rolls back atomically and preserves all previous25 migration checksums',()=>{
 const db=new DatabaseSync(':memory:');try{migrate(db,migrations.slice(0,25));const before=db.prepare('SELECT * FROM schema_migrations').all();assert.ok(migrations[25]);
  assert.throws(()=>migrate(db,[...migrations.slice(0,25),{version:26,sql:migrations[25]!.sql+'; INSERT INTO missing_candidate_fault VALUES(1);'}]));
  assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,25);assert.deepEqual(db.prepare('SELECT * FROM schema_migrations').all(),before);
  migrate(db,migrations.slice(0,26));assert.deepEqual(db.prepare('SELECT * FROM schema_migrations WHERE version<=25').all(),before);
 }finally{db.close();}
});

test('candidate and confirmed-action runtime schemas match the strict documented contracts',()=>{
 const documented=JSON.parse(readFileSync(new URL('../../../AI-Collaboration-Board-Docs/contracts/openapi.json',import.meta.url),'utf8')).components.schemas;
 const convert=(v:any):any=>Array.isArray(v)?v.map(convert):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='$ref'?'#/components/schemas/'+String(x).slice(0,-1):convert(x)])):v;
 for(const [name,schema]of Object.entries(candidateSchemas))assert.deepEqual(documented[name],convert(schema),name);
});
