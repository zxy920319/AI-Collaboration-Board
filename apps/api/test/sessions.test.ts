import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
test('three sessions sharing a tool token require distinct server-bound credentials; a body UUID never authenticates another session',async t=>{
 const f=await localFixture(t);const project=(await f.write('POST','/projects',{name:'Sessions',key:'SESSION',default_ticket_type:'general'})).json().data,agent=(await f.write('POST','/agents',{name:'Codex'})).json().data;
 const issued=await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:project.id,scopes:['read','plan:write']}]});assert.equal(issued.statusCode,201);const token=issued.json().data;
 const sessions=[];for(let i=0;i<3;i++){const created=await f.write('POST',`/projects/${project.id}/sessions`,{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null});assert.equal(created.statusCode,201);sessions.push(created.json().data);}
 assert.equal(new Set(sessions.map(s=>s.id)).size,3);assert.ok(sessions.every(s=>s.runtime==='unknown'&&s.writer_state==='none'&&!s.capabilities.turn_start));
 const creds:{token_secret:string}[]=[];for(const session of sessions){const created=await f.write('POST',`/sessions/${session.id}/credentials`,{token_id:token.id});assert.equal(created.statusCode,201);creds.push(created.json().data);}
 assert.equal(new Set(creds.map(c=>c.token_secret)).size,3);
 const write=(index:number,path:string,body:object,etag?:string,key=randomUUID())=>f.app.inject({method:'POST',url:'/api/v1'+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+creds[index]!.token_secret,'x-planning-reason':encodeURIComponent('按照 owner 指导整理任务'),'idempotency-key':key,...(etag?{'if-match':etag}:{})},payload:body});
 const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC-1',text:'Checked',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
 const missingReason=await f.app.inject({method:'POST',url:`/api/v1/projects/${project.id}/tickets`,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+creds[0]!.token_secret,'idempotency-key':randomUUID()},payload:{title:'No rationale',type:'general',definition,completion_gate:'work_completed',priority:'P2'}});assert.equal(missingReason.statusCode,422);
 const created=await write(0,`/projects/${project.id}/tickets`,{title:'Planned',type:'general',definition,completion_gate:'work_completed',priority:'P2'});assert.equal(created.statusCode,201);
 const event=f.store.db.prepare("SELECT actor_id,payload FROM hierarchy_events WHERE object_id=? AND action='ticket.created'").get(created.json().data.id)!;assert.equal(event.actor_id,agent.id);assert.equal(JSON.parse(String(event.payload)).session_id,sessions[0].id);assert.equal(JSON.parse(String(event.payload)).planning_reason,'按照 owner 指导整理任务');
 const instPath=`/projects/${project.id}/instruction`;let inst=(await f.read(instPath)).json().data;inst=(await f.write('PATCH',instPath,{body:'Project rules'},inst.etag)).json().data;const revision=(await f.write('POST',instPath+'/publish',{change_note:'v1'},inst.etag)).json().data;
 assert.equal((await write(0,instPath+'/acks',{session_id:sessions[1].id,revision:revision.revision,sha256:revision.sha256})).statusCode,403);
 assert.equal((await write(0,instPath+'/acks',{session_id:sessions[0].id,revision:revision.revision,sha256:revision.sha256})).statusCode,201);
 assert.equal((await write(0,instPath+'/publish',{change_note:'Unauthorized'},inst.etag)).statusCode,403);
 await f.write('POST',`/tokens/${token.id}/revoke`,{reason:'Withdraw parent grant'},token.etag);
 assert.equal((await write(0,`/projects/${project.id}/tickets`,{title:'No authority',type:'general',definition,completion_gate:'work_completed',priority:'P2'})).statusCode,401);
});

test('session planning grants enforce field authority and stale explicit acknowledgements remain stale after publication',async t=>{
 const f=await localFixture(t);const project=(await f.write('POST','/projects',{name:'Planning',key:'PLAN',default_ticket_type:'general'})).json().data,foreign=(await f.write('POST','/projects',{name:'Foreign',key:'OTHER',default_ticket_type:'general'})).json().data,agent=(await f.write('POST','/agents',{name:'Planner'})).json().data;
 const parent=(await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:project.id,scopes:['read','plan:write']},{project_id:foreign.id,scopes:['read','plan:write']}]})).json().data;
 const session=(await f.write('POST',`/projects/${project.id}/sessions`,{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
 const creds=[];for(let i=0;i<2;i++)creds.push((await f.write('POST',`/sessions/${session.id}/credentials`,{token_id:parent.id})).json().data);
 const send=(secret:string,method:'GET'|'POST'|'PATCH',path:string,body?:object,etag?:string,key=randomUUID())=>f.app.inject({method,url:'/api/v1'+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+secret,'x-planning-reason':encodeURIComponent('按照 owner 指导调整规划'),'idempotency-key':key,...(etag?{'if-match':etag}:{})},...(body?{payload:body}:{})});
 const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC-1',text:'Checked',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},body={title:'Scoped plan',type:'general',definition,completion_gate:'work_completed',priority:'P2'},key=randomUUID();
 const card=(await send(creds[0].token_secret,'POST',`/projects/${project.id}/tickets`,body,undefined,key)).json().data;
 assert.equal((await send(creds[1].token_secret,'POST',`/projects/${project.id}/tickets`,body,undefined,key)).json().data.id,card.id);
 assert.equal((await send(creds[0].token_secret,'GET',`/projects/${foreign.id}`)).statusCode,404);
 assert.equal((await send(creds[0].token_secret,'GET',`/projects/${project.id}/sessions`)).statusCode,403);
 assert.equal((await send(creds[0].token_secret,'GET',`/sessions/${session.id}`)).statusCode,403);
 const archived=await send(creds[0].token_secret,'PATCH',`/tickets/${card.id}`,{archived:true},card.etag);assert.equal(archived.statusCode,200,archived.body);assert.equal((await send(creds[0].token_secret,'PATCH',`/tickets/${card.id}`,{archived:false},archived.json().data.etag)).statusCode,200);
 assert.equal((await send(creds[0].token_secret,'PATCH',`/tickets/${card.id}`,{assignee:null},card.etag)).statusCode,403);
 assert.equal((await send(creds[0].token_secret,'POST',`/agents/${agent.id}/tokens`,{project_grants:[]})).statusCode,403);
 const privateSpec=(await f.write('POST',`/projects/${project.id}/specs`,{title:'Published',body:'Public'})).json().data;await f.write('POST',`/specs/${privateSpec.id}/publish`,{change_note:'v1'},privateSpec.etag);let spec=(await f.read(`/specs/${privateSpec.id}`)).json().data;spec=(await f.write('PATCH',`/specs/${spec.id}`,{body:'PRIVATE_OWNER_SPEC'},spec.etag)).json().data;
 const revised=await send(creds[0].token_secret,'PATCH',`/specs/${spec.id}`,{title:'Planned title'},spec.etag);assert.equal(revised.statusCode,200);assert.equal(revised.json().data.draft_body,'PRIVATE_OWNER_SPEC');
 const audit=f.store.db.prepare("SELECT actor_id,payload FROM hierarchy_events WHERE object_id=? AND action='spec.draft_updated' ORDER BY sequence DESC LIMIT 1").get(spec.id)!;assert.equal(audit.actor_id,agent.id);assert.equal(JSON.parse(String(audit.payload)).planning_reason,'按照 owner 指导调整规划');assert.equal(JSON.parse(String(audit.payload)).source_etag,spec.etag);
 const instPath=`/projects/${project.id}/instruction`;let inst=(await f.read(instPath)).json().data;
 const edited=await send(creds[0].token_secret,'PATCH',instPath,{body:'User requested draft'},inst.etag);assert.equal(edited.statusCode,200,edited.body);inst=edited.json().data;assert.equal((await send(creds[0].token_secret,'POST',instPath+'/publish',{change_note:'Publication requires separate grant'},inst.etag)).statusCode,403);
 inst=(await f.write('PATCH',instPath,{body:'v1'},inst.etag)).json().data;let revision=(await f.write('POST',instPath+'/publish',{change_note:'v1'},inst.etag)).json().data;
 assert.equal((await send(creds[0].token_secret,'POST',instPath+'/acks',{session_id:session.id,revision:1,sha256:revision.sha256})).statusCode,201);
 inst=(await f.read(instPath)).json().data;inst=(await f.write('PATCH',instPath,{body:'v2'},inst.etag)).json().data;await f.write('POST',instPath+'/publish',{change_note:'v2'},inst.etag);
 await send(creds[0].token_secret,'GET',instPath);assert.equal((await f.read(instPath+'/acks')).json().data[0].revision,1);
 assert.equal((await send(creds[0].token_secret,'POST',instPath+'/acks',{session_id:session.id,revision:1,sha256:revision.sha256})).statusCode,409);
 revision=(await f.read(instPath)).json().data.published;assert.equal((await send(creds[0].token_secret,'POST',instPath+'/acks',{session_id:session.id,revision:2,sha256:revision.sha256})).statusCode,201);
 assert.equal((await f.read(instPath+'/acks')).json().data[0].revision,2);
});

test('live authority is rechecked inside the command transaction after body wait and before cached replay',async t=>{
 let now=Date.now(),invalidate=()=>{};const f=await localFixture(t,()=>now,app=>app.addHook('preParsing',async(request,_reply,payload)=>{if(request.headers['x-test-inflight'])invalidate();return payload;}));
 const project=(await f.write('POST','/projects',{name:'Timing',key:'TIMING',default_ticket_type:'general'})).json().data,agent=(await f.write('POST','/agents',{name:'Planner'})).json().data,parent=(await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:project.id,scopes:['read','plan:write']}]})).json().data,session=(await f.write('POST',`/projects/${project.id}/sessions`,{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
 let credential=(await f.write('POST',`/sessions/${session.id}/credentials`,{token_id:parent.id,expires_at:new Date(now+1000).toISOString()})).json().data;
 const body={title:'Timed plan',type:'general',definition:{description:'Work',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'};
 const send=(inflight:boolean,key=randomUUID())=>f.app.inject({method:'POST',url:`/api/v1/projects/${project.id}/tickets`,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+credential.token_secret,'x-planning-reason':encodeURIComponent('按照 owner 指导整理计划'),'idempotency-key':key,...(inflight?{'x-test-inflight':'yes'}:{})},payload:body});
 invalidate=()=>{now+=1001;};assert.equal((await send(true)).statusCode,401);assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM tickets').get()!.n,0);
 credential=(await f.write('POST',`/sessions/${session.id}/credentials`,{token_id:parent.id})).json().data;const key=randomUUID();assert.equal((await send(false,key)).statusCode,201);
 invalidate=()=>{f.store.db.prepare('UPDATE agent_tokens SET revoked=1,row_version=row_version+1 WHERE id=?').run(parent.id);};assert.equal((await send(true,key)).statusCode,401);assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM tickets').get()!.n,1);
});
