import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
test('agent token plaintext appears once, rotation revokes old credential and disabled agent never falls back to owner cookie',async t=>{
 const f=await localFixture(t);const project=(await f.write('POST','/projects',{name:'Visible',key:'VISIBLE',default_ticket_type:'general'})).json().data,hidden=(await f.write('POST','/projects',{name:'Hidden',key:'HIDDEN',default_ticket_type:'general'})).json().data;
 const created=await f.write('POST','/agents',{name:'Codex'});assert.equal(created.statusCode,201);const agent=created.json().data,key=randomUUID(),body={project_grants:[{project_id:project.id,scopes:['read']}]};
 const issue=await f.write('POST',`/agents/${agent.id}/tokens`,body,undefined,key);assert.equal(issue.statusCode,201);const token=issue.json().data;assert.ok(token.token_secret.length>=64);
 const replay=(await f.write('POST',`/agents/${agent.id}/tokens`,body,undefined,key)).json().data;assert.equal(replay.token_secret,null);assert.equal(replay.secret_reissue_required,true);
 assert.ok(!JSON.stringify(f.store.db.prepare('SELECT * FROM idempotency').all()).includes(token.token_secret));
 const read=(path:string,secret=token.token_secret,cookie=false)=>f.app.inject({url:'/api/v1'+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+secret,...(cookie?{cookie:f.headers.cookie}:{})}});
 assert.deepEqual((await read('/projects')).json().data.map((p:{id:string})=>p.id),[project.id]);assert.equal((await read(`/projects/${hidden.id}`)).statusCode,404);
 assert.equal((await read(`/projects/${hidden.id}/instruction`)).statusCode,404);
 const rotated=(await f.write('POST',`/agents/${agent.id}/tokens`,{...body,rotate_token_id:token.id})).json().data;assert.equal((await read('/projects')).statusCode,401);assert.equal((await read('/projects',rotated.token_secret)).statusCode,200);
 const disable=await f.write('PATCH',`/agents/${agent.id}`,{disabled:true},agent.etag);assert.equal(disable.statusCode,200);assert.equal((await read('/projects',rotated.token_secret,true)).statusCode,403);
});

test('current grants protect object history and cursors, revoke and expiry win before reads, rate limits aggregate tokens',async t=>{
 let now=Date.now();const f=await localFixture(t,()=>now);const a=(await f.write('POST','/projects',{name:'A',key:'ALPHA',default_ticket_type:'general'})).json().data,b=(await f.write('POST','/projects',{name:'B',key:'BRAVO',default_ticket_type:'general'})).json().data;
 const agent=(await f.write('POST','/agents',{name:'Reader'})).json().data;
 const issue=(projects:string[],extra:object={})=>f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:projects.map(project_id=>({project_id,scopes:['read']})),...extra});
 const first=(await issue([a.id,b.id])).json().data,second=(await issue([b.id])).json().data;
 const get=(secret:string,path:string)=>f.app.inject({url:'/api/v1'+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+secret}});
 const ownerCursor=(await f.read('/projects?limit=1')).json().page.next_cursor;assert.equal((await get(first.token_secret,'/projects?limit=1&cursor='+ownerCursor)).statusCode,409);
 const node=(await f.write('POST',`/projects/${a.id}/nodes`,{title:'Secret node'})).json().data;
 assert.equal((await get(second.token_secret,`/projects/${a.id}/nodes`)).statusCode,404);
 const spec=(await f.write('POST',`/projects/${a.id}/specs`,{title:'Private',body:'Original'})).json().data;await f.write('POST',`/specs/${spec.id}/publish`,{change_note:'v1'},spec.etag);
 assert.equal((await get(second.token_secret,`/specs/${spec.id}/revisions/1`)).statusCode,404);
 const mutation=await f.app.inject({method:'PATCH',url:'/api/v1/nodes/'+node.id,headers:{...f.headers,authorization:'Bearer '+first.token_secret,'idempotency-key':randomUUID(),'if-match':node.etag},payload:{title:'Forbidden'}});assert.equal(mutation.statusCode,403);
 const revoked=await f.write('POST',`/tokens/${first.id}/revoke`,{reason:'Withdraw'},first.etag);assert.equal(revoked.statusCode,200);assert.equal((await get(first.token_secret,'/projects')).statusCode,401);
 const expiring=(await issue([b.id],{expires_at:new Date(now+1000).toISOString()})).json().data;now+=1001;assert.equal((await get(expiring.token_secret,'/projects')).statusCode,401);
 now+=60000;for(let i=0;i<120;i++)assert.equal((await get(second.token_secret,'/projects')).statusCode,200);
 const another=(await issue([b.id])).json().data;const limited=await get(another.token_secret,'/projects');assert.equal(limited.statusCode,429);assert.equal(limited.headers['retry-after'],'60');
});

test('agent read projections never disclose unpublished Instructions, Spec bodies or draft titles',async t=>{
 const f=await localFixture(t);const project=(await f.write('POST','/projects',{name:'Publications',key:'PUBS',default_ticket_type:'general'})).json().data,agent=(await f.write('POST','/agents',{name:'Reader'})).json().data,token=(await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:project.id,scopes:['read']}]})).json().data;
 const get=(path:string)=>f.app.inject({url:'/api/v1'+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+token.token_secret}});
 const path=`/projects/${project.id}/instruction`;let inst=(await f.read(path)).json().data;inst=(await f.write('PATCH',path,{body:'OWNER_INSTRUCTION_DRAFT'},inst.etag)).json().data;
 let response=await get(path);assert.equal(response.statusCode,200);assert.ok(!response.body.includes('OWNER_INSTRUCTION_DRAFT'));assert.equal(response.json().data.draft_body,null);
 await f.write('POST',path+'/publish',{change_note:'Public'},inst.etag);inst=(await f.read(path)).json().data;await f.write('PATCH',path,{body:'PRIVATE_NEXT_RULES'},inst.etag);
 response=await get(path);assert.ok(!response.body.includes('PRIVATE_NEXT_RULES'));assert.equal(response.json().data.published.body,'OWNER_INSTRUCTION_DRAFT');
 const first=(await f.write('POST',`/projects/${project.id}/specs`,{title:'Published title',body:'Public body'})).json().data;await f.write('POST',`/specs/${first.id}/publish`,{change_note:'v1'},first.etag);
 const current=(await f.read(`/specs/${first.id}`)).json().data;await f.write('PATCH',`/specs/${first.id}`,{title:'PRIVATE_NEXT_TITLE',body:'PRIVATE_NEXT_SPEC'},current.etag);
 const unpublished=(await f.write('POST',`/projects/${project.id}/specs`,{title:'UNPUBLISHED_TITLE',body:'UNPUBLISHED_BODY'})).json().data;
 for(const path of [`/specs/${first.id}`,`/projects/${project.id}/specs`]){const result=await get(path);assert.equal(result.statusCode,200);assert.ok(!/PRIVATE_NEXT|UNPUBLISHED/.test(result.body));}
 assert.equal((await get(`/specs/${unpublished.id}`)).statusCode,404);assert.equal((await get(`/specs/${first.id}/revisions/1`)).json().data.body,'Public body');
 assert.equal((await f.read(`/specs/${first.id}`)).json().data.draft_body,'PRIVATE_NEXT_SPEC');
});
