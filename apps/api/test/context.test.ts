import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {canonicalJSON,contentHash} from '../src/local/canonical.ts';
import {defaultPublication} from '../src/local/default-instructions.ts';
import {localFixture} from './local-fixture.ts';

test('canonical context bytes and hash match Python Unicode fixtures and reject invalid numeric/text values',()=>{
 const fixtures=JSON.parse(readFileSync(new URL('../../../experiments/dev-07/canonical-fixtures.json',import.meta.url),'utf8'));
 for(const c of fixtures.cases){assert.equal(canonicalJSON(c.input),c.canonical);assert.equal(contentHash(c.input),c.sha256);}
 for(const invalid of [NaN,Infinity,1.5,9007199254740992,undefined,{a:undefined},'\ud800'])assert.throws(()=>canonicalJSON(invalid));
});
test('grandchild context includes complete ancestor requirements and published sources, has stable hash and rejects stale/cross-ticket comparisons',async t=>{
 const f=await localFixture(t);const project=(await f.write('POST','/projects',{name:'Context',key:'CONTEXT',default_ticket_type:'general'})).json().data;
 const base={description:'Work',scope:['范围'],out_of_scope:[],acceptance:[{id:'AC-1',text:'完整验收',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
 const create=(title:string,parent_ticket_id?:string)=>f.write('POST',`/projects/${project.id}/tickets`,{title,type:'general',definition:{...base,description:title},completion_gate:'work_completed',priority:'P2',...(parent_ticket_id?{parent_ticket_id}:{})});
 const parent=(await create('父约束')).json().data,child=(await create('子约束',parent.id)).json().data,leaf=(await create('孙卡',child.id)).json().data;
 const path=`/tickets/${leaf.id}/context`;assert.equal((await f.read(path)).statusCode,200);
 const instPath=`/projects/${project.id}/instruction`;let instruction=(await f.read(instPath)).json().data;instruction=(await f.write('PATCH',instPath,{body:'共同发布要求'},instruction.etag)).json().data;await f.write('POST',instPath+'/publish',{change_note:'v1'},instruction.etag);
 const first=await f.read(path);assert.equal(first.statusCode,200);const snapshot=first.json().data;assert.equal(snapshot.content.ancestors.length,2);assert.equal(snapshot.content.ancestors[0].definition.description,'父约束');assert.equal(snapshot.content.ancestors[1].definition.acceptance[0].text,'完整验收');assert.equal(snapshot.snapshot_sha256,contentHash(snapshot.content));assert.equal(first.headers['x-ticket-etag'],leaf.etag);
 const cached=await f.app.inject({url:'/api/v1'+path,headers:{...f.headers,'if-none-match':first.headers.etag}});assert.equal(cached.statusCode,304);
 assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM context_snapshots').get()!.n,2);
 let root=(await f.read(`/tickets/${parent.id}`)).json().data;await f.write('PATCH',`/tickets/${parent.id}`,{definition:{...root.definition,scope:['更新的父范围']}},root.etag);
 const latest=(await f.read(path)).json().data;assert.notEqual(latest.snapshot_sha256,snapshot.snapshot_sha256);
 const changes=(await f.read(path+'/changes?since_snapshot_id='+snapshot.snapshot_id)).json().data;assert.ok(changes.changed_sections.includes('ancestors'));
 assert.equal((await f.read(`/tickets/${child.id}/context/changes?since_snapshot_id=${snapshot.snapshot_id}`)).statusCode,404);
 const before=(await f.read(`/projects/${project.id}`)).json().data;await f.write('PATCH',`/projects/${project.id}`,{name:'Cosmetic change'},before.etag);assert.equal((await f.read(path)).json().data.snapshot_sha256,latest.snapshot_sha256);
});

test('repository configuration has an independent revision and credential-bearing URLs are rejected',async t=>{
 const f=await localFixture(t);let p=(await f.write('POST','/projects',{name:'Sources',key:'SOURCE',default_ticket_type:'general'})).json().data;
 assert.equal((await f.write('PATCH',`/projects/${p.id}`,{repository:{canonical_url:'https://user:password@example.invalid/repo',integration_branch:'main'}},p.etag)).statusCode,422);
 p=(await f.write('PATCH',`/projects/${p.id}`,{repository:{canonical_url:'https://example.invalid/repo',integration_branch:'main'}},p.etag)).json().data;assert.match(p.repository.id,/^[a-f0-9-]{36}$/);
 const instPath=`/projects/${p.id}/instruction`;let instruction=(await f.read(instPath)).json().data;instruction=(await f.write('PATCH',instPath,{body:'Rules'},instruction.etag)).json().data;await f.write('POST',instPath+'/publish',{change_note:'v1'},instruction.etag);
 const ticket=(await f.write('POST',`/projects/${p.id}/tickets`,{title:'Code',type:'code',definition:{description:'Work',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})).json().data,path=`/tickets/${ticket.id}/context`;
 const first=(await f.read(path)).json().data;assert.equal(first.content.repository.configuration_revision,1);
 p=(await f.read(`/projects/${p.id}`)).json().data;p=(await f.write('PATCH',`/projects/${p.id}`,{name:'Cosmetic',repository:p.repository},p.etag)).json().data;assert.equal((await f.read(path)).json().data.snapshot_sha256,first.snapshot_sha256);
 p=(await f.read(`/projects/${p.id}`)).json().data;await f.write('PATCH',`/projects/${p.id}`,{repository:{...p.repository,integration_branch:'review'}},p.etag);
 const next=(await f.read(path)).json().data;assert.equal(next.content.repository.configuration_revision,2);assert.notEqual(next.snapshot_sha256,first.snapshot_sha256);
});
test('oversize context is rejected without truncation or partial snapshot, and unfinished/cancelled dependencies are not completion evidence',async t=>{
 const f=await localFixture(t);const p=(await f.write('POST','/projects',{name:'Limits',key:'LIMIT',default_ticket_type:'general'})).json().data;
 const instPath=`/projects/${p.id}/instruction`;let instruction=(await f.read(instPath)).json().data;instruction=(await f.write('PATCH',instPath,{body:'Rules'},instruction.etag)).json().data;await f.write('POST',instPath+'/publish',{change_note:'v1'},instruction.etag);
 const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
 const make=(definition:object)=>f.write('POST',`/projects/${p.id}/tickets`,{title:'Task',type:'general',definition,completion_gate:'work_completed',priority:'P2'});
 const valid=(await make({...definition,description:'x'.repeat(70*1024)})).json().data;assert.equal((await f.read(`/tickets/${valid.id}/context`)).statusCode,200);
 const largeParent=(await make({...definition,description:'x'.repeat(280*1024)})).json().data;
 const huge=(await f.write('POST',`/projects/${p.id}/tickets`,{title:'Large child',type:'general',definition:{...definition,description:'x'.repeat(280*1024)},parent_ticket_id:largeParent.id,completion_gate:'work_completed',priority:'P2'})).json().data;
 const rejected=await f.read(`/tickets/${huge.id}/context`);assert.equal(rejected.statusCode,422);assert.equal(rejected.json().error.code,'CONTEXT_TOO_LARGE');assert.equal(rejected.json().error.details.limit_bytes,512*1024);assert.ok(rejected.json().error.details.size_bytes>512*1024);assert.ok(rejected.json().error.details.related_ids.includes(largeParent.id));assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM context_snapshots WHERE ticket_id=?').get(huge.id)!.n,0);
 const dependency=(await make(definition)).json().data,target=(await make({...definition,depends_on_ids:[dependency.id]})).json().data;
 assert.equal((await f.read(`/tickets/${target.id}/context`)).json().error.code,'DEPENDENCY_NOT_DONE');await f.write('POST',`/tickets/${dependency.id}/transition`,{action:'cancel',reason:'No longer planned'},dependency.etag);assert.equal((await f.read(`/tickets/${target.id}/context`)).json().error.code,'DEPENDENCY_NOT_DONE');
});

test('a first conditional context read creates neither a snapshot nor an acknowledgement; revoked bearer cannot receive 304',async t=>{
 const f=await localFixture(t);const p=(await f.write('POST','/projects',{name:'Conditional',key:'COND',default_ticket_type:'general'})).json().data,instPath=`/projects/${p.id}/instruction`;let instruction=(await f.read(instPath)).json().data;instruction=(await f.write('PATCH',instPath,{body:'Rules'},instruction.etag)).json().data;const published=(await f.write('POST',instPath+'/publish',{change_note:'v1'},instruction.etag)).json().data;
 const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]},ticket=(await f.write('POST',`/projects/${p.id}/tickets`,{title:'Task',type:'general',definition,completion_gate:'work_completed',priority:'P2'})).json().data;
 const expected={schema_version:2,default_instruction:defaultPublication,ticket:{id:ticket.id,key:ticket.key,task_version:1,assignment_epoch:0,type:'general',definition,parent_ticket_id:null,session_id:null},instruction:{revision:1,body:published.body,sha256:published.sha256},specs:[],dependencies:[],repository:null,ancestors:[],tool_manifest:{revision:0,sha256:contentHash([])},reference_ids:[]},etag='"context-'+contentHash(expected)+'"',path=`/tickets/${ticket.id}/context`;
 for(const validator of [etag,'W/'+etag,'"another-tag", W/'+etag,'*']){const response=await f.app.inject({url:'/api/v1'+path,headers:{...f.headers,'if-none-match':validator}});assert.equal(response.statusCode,304);}assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM context_snapshots').get()!.n,0);assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM instruction_acks').get()!.n,0);
 const agent=(await f.write('POST','/agents',{name:'Reader'})).json().data,token=(await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:p.id,scopes:['read']}]})).json().data;await f.write('POST',`/tokens/${token.id}/revoke`,{reason:'Withdraw'},token.etag);
 assert.equal((await f.app.inject({url:'/api/v1'+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+token.token_secret,'if-none-match':etag}})).statusCode,401);
});
test('context uses unioned published Specs only; private drafts and unrelated publications do not invalidate its signature',async t=>{
 const f=await localFixture(t);const p=(await f.write('POST','/projects',{name:'Sources',key:'SOURCES',default_ticket_type:'general'})).json().data,instPath=`/projects/${p.id}/instruction`;let instruction=(await f.read(instPath)).json().data;instruction=(await f.write('PATCH',instPath,{body:'Published rules'},instruction.etag)).json().data;await f.write('POST',instPath+'/publish',{change_note:'v1'},instruction.etag);
 const a=(await f.write('POST',`/projects/${p.id}/specs`,{title:'Relevant',body:'Shared requirements'})).json().data,b=(await f.write('POST',`/projects/${p.id}/specs`,{title:'Unrelated',body:'Other requirements'})).json().data;for(const doc of [a,b])await f.write('POST',`/specs/${doc.id}/publish`,{change_note:'v1'},doc.etag);
 const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC-1',text:'All required',required:true}],spec_ids:[a.id],depends_on_ids:[],resource_scopes:[]},body={title:'Task',type:'general',definition,completion_gate:'work_completed',priority:'P2'},parent=(await f.write('POST',`/projects/${p.id}/tickets`,body)).json().data,leaf=(await f.write('POST',`/projects/${p.id}/tickets`,{...body,parent_ticket_id:parent.id})).json().data,path=`/tickets/${leaf.id}/context`;
 const first=(await f.read(path)).json().data;assert.equal(first.content.specs.length,1);assert.equal(first.content.specs[0].id,a.id);
 let relevant=(await f.read(`/specs/${a.id}`)).json().data;relevant=(await f.write('PATCH',`/specs/${a.id}`,{body:'PRIVATE_RELEVANT_DRAFT'},relevant.etag)).json().data;
 let unrelated=(await f.read(`/specs/${b.id}`)).json().data;unrelated=(await f.write('PATCH',`/specs/${b.id}`,{body:'Unrelated v2'},unrelated.etag)).json().data;await f.write('POST',`/specs/${b.id}/publish`,{change_note:'v2'},unrelated.etag);
 const unchanged=await f.read(path);assert.equal(unchanged.json().data.snapshot_sha256,first.snapshot_sha256);assert.ok(!unchanged.body.includes('PRIVATE_RELEVANT_DRAFT'));assert.ok(!unchanged.body.includes('Unrelated v2'));
 await f.write('POST',`/specs/${a.id}/publish`,{change_note:'v2'},relevant.etag);const changed=(await f.read(path+'/changes?since_snapshot_id='+first.snapshot_id)).json().data;assert.deepEqual(changed.changed_sections,['specs']);
});

test('parent dependency IDs stay in ancestor constraints without gating a child that has no direct dependencies',async t=>{
 const f=await localFixture(t);const p=(await f.write('POST','/projects',{name:'Direct',key:'DIRECT',default_ticket_type:'general'})).json().data;const instPath=`/projects/${p.id}/instruction`;let inst=(await f.read(instPath)).json().data;inst=(await f.write('PATCH',instPath,{body:'Rules'},inst.etag)).json().data;await f.write('POST',instPath+'/publish',{change_note:'v1'},inst.etag);
 const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]},body={title:'Task',type:'general',definition,completion_gate:'work_completed',priority:'P2'},external=(await f.write('POST',`/projects/${p.id}/tickets`,body)).json().data,parent=(await f.write('POST',`/projects/${p.id}/tickets`,{...body,definition:{...definition,depends_on_ids:[external.id]}})).json().data,child=(await f.write('POST',`/projects/${p.id}/tickets`,{...body,parent_ticket_id:parent.id})).json().data;
 const response=await f.read(`/tickets/${child.id}/context`);assert.equal(response.statusCode,200);assert.deepEqual(response.json().data.content.dependencies,[]);assert.deepEqual(response.json().data.content.ancestors[0].definition.depends_on_ids,[external.id]);
});
test('repository alias set ordering and optional empty defaults do not invalidate context',async t=>{
 const f=await localFixture(t);let p=(await f.write('POST','/projects',{name:'Aliases',key:'ALIASES',default_ticket_type:'general'})).json().data;
 const repository={canonical_url:'https://example.invalid/repo',integration_branch:'main'};
 p=(await f.write('PATCH',`/projects/${p.id}`,{repository},p.etag)).json().data;const version=()=>Number(f.store.db.prepare('SELECT repository_revision AS revision FROM projects WHERE id=?').get(p.id)!.revision);
 const instPath=`/projects/${p.id}/instruction`;let inst=(await f.read(instPath)).json().data;inst=(await f.write('PATCH',instPath,{body:'Rules'},inst.etag)).json().data;await f.write('POST',instPath+'/publish',{change_note:'v1'},inst.etag);
 const ticket=(await f.write('POST',`/projects/${p.id}/tickets`,{title:'Task',type:'general',definition:{description:'Work',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})).json().data;
 const current=async()=>(await f.read(`/tickets/${ticket.id}/context`)).json().data.snapshot_sha256;
 const originalHash=await current();p=(await f.read(`/projects/${p.id}`)).json().data;
 assert.equal(version(),1);p=(await f.write('PATCH',`/projects/${p.id}`,{repository:{...repository,aliases:[],provider_repo_id:null}},p.etag)).json().data;assert.equal(version(),1);assert.equal(await current(),originalHash);
 p=(await f.write('PATCH',`/projects/${p.id}`,{repository:{...repository,aliases:['git@example.invalid:repo','ssh://git@example.invalid/repo']}},p.etag)).json().data;assert.equal(version(),2);const expandedHash=await current();assert.notEqual(expandedHash,originalHash);
 p=(await f.write('PATCH',`/projects/${p.id}`,{repository:{...repository,aliases:['ssh://git@example.invalid/repo','git@example.invalid:repo']}},p.etag)).json().data;assert.equal(version(),2);assert.equal(await current(),expandedHash);
 await f.write('PATCH',`/projects/${p.id}`,{repository:{...p.repository,integration_branch:'review'}},p.etag);assert.equal(version(),3);assert.notEqual(await current(),expandedHash);
});
