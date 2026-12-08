import {randomUUID} from 'node:crypto';
import {contentHash} from '../src/local/canonical.ts';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {localFixture} from './local-fixture.ts';
test('PR observations are append-only results with compare-and-swap and never change task requirements',async t=>{
 const f=await localFixture(t),p=(await f.write('POST','/projects',{name:'PR',key:'PRS',default_ticket_type:'general'})).json().data;
 const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
 const c=(await f.write('POST','/projects/'+p.id+'/tickets',{title:'PR work',type:'general',definition,completion_gate:'work_completed',priority:'P2'})).json().data;
 const body={expected_latest_id:null,url:'https://example.invalid/repo/pull/1',state:'open',summary:'Implemented requested work',tests:[],remaining:['Review pending']};
 const first=await f.write('POST','/tickets/'+c.id+'/pull-request',body,c.etag);assert.equal(first.statusCode,201,first.body);
 const second=await f.write('POST','/tickets/'+c.id+'/pull-request',{...body,state:'merged',expected_latest_id:first.json().data.id},c.etag);assert.equal(second.statusCode,201,second.body);
 assert.equal((await f.write('POST','/tickets/'+c.id+'/pull-request',body,c.etag)).statusCode,412);
 const unchanged=(await f.read('/tickets/'+c.id)).json().data;assert.deepEqual(unchanged.definition,definition);assert.equal(unchanged.state,'todo');
 const list=await f.read('/tickets/'+c.id+'/pull-requests');assert.equal(list.json().data.length,2);const exported=await f.read('/workspace/export');assert.equal(exported.statusCode,200,exported.body);const target=await localFixture(t),bundle=exported.json().data,restored=await target.write('POST','/workspace/import/apply',{preview_hash:contentHash(bundle),import_bundle:bundle});assert.equal(restored.statusCode,200,restored.body);assert.equal(target.store.db.prepare('SELECT count(*) n FROM merge_leases').get()!.n,0);
});

test('result routes honor project scopes and exact task session even on subproject branches',async t=>{
 const f=await localFixture(t),p=(await f.write('POST','/projects',{name:'Authority',key:'AUTH',default_ticket_type:'general'})).json().data,a=(await f.write('POST','/agents',{name:'Author'})).json().data,b=(await f.write('POST','/agents',{name:'Other'})).json().data;
 const session=async(agent:any)=>(await f.write('POST','/projects/'+p.id+'/sessions',{agent_id:agent.id,provider:'external',binding_mode:'managed',directory_grant_id:null})).json().data,s=await session(a),other=await session(b);
 const credential=async(agent:any,session:any,scopes:string[])=>{const token=(await f.write('POST','/agents/'+agent.id+'/tokens',{project_grants:[{project_id:p.id,scopes}]})).json().data;return (await f.write('POST','/sessions/'+session.id+'/credentials',{token_id:token.id})).json().data.token_secret;};
 const own=await credential(a,s,['read','execution:report']),foreign=await credential(b,other,['read','execution:report']),reader=await credential(a,s,['read']);let c=(await f.write('POST','/projects/'+p.id+'/tickets',{title:'Subproject',work_branch:'dev.scope'})).json().data;c=(await f.write('PATCH','/tickets/'+c.id,{assignee:{kind:'agent',id:a.id},session_id:s.id},c.etag)).json().data;
 const body={expected_latest_id:null,url:'https://example.invalid/pr/1',state:'open',summary:'Result',tests:[],remaining:[]},send=(secret:string,method:'GET'|'POST',path:string)=>f.app.inject({method,url:'/api/v1/tickets/'+c.id+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+secret,'x-planning-reason':'User authorized results','idempotency-key':randomUUID(),'if-match':c.etag},...(method==='POST'?{payload:body}:{})});
 assert.equal((await send(own,'GET','/integration')).statusCode,200);assert.equal((await send(own,'GET','/pull-requests')).statusCode,200);assert.equal((await send(foreign,'POST','/pull-request')).statusCode,403);assert.equal((await send(reader,'POST','/pull-request')).statusCode,403);const saved=await send(own,'POST','/pull-request');assert.equal(saved.statusCode,201,saved.body);
});
