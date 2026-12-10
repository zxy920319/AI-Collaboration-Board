import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';

test('one owner connection authorizes future projects and revocation reaches all derived sessions',async t=>{
 let saved:{agentId:string;credential:string}|null=null,installs=0;
 const f=await localFixture(t,Date.now,undefined,{codexConnection:{verifyAccess:async()=>true,detect:()=>({binary:'C:/Codex/codex.exe',version:'test',auth:'authenticated'}),saveAuthorization:(value:any)=>{saved=value;},installSkill:()=>{installs++;}}});
 let status=await f.read('/local/codex-connection');assert.equal(status.statusCode,200,status.body);assert.equal(status.json().data.connected,false);
 const connected=await f.write('POST','/local/codex-connection',{confirm_all_projects:true},status.json().data.etag);assert.equal(connected.statusCode,200,connected.body);assert.equal(connected.json().data.connected,false);assert.equal((await f.read('/local/codex-connection')).json().data.connected,true);assert.equal(connected.json().data.all_projects,true);assert.equal(installs,1);assert.ok(saved);assert.ok(!/ac[bs]_[0-9a-f]{64}/.test(connected.body));
 const project=(await f.write('POST','/projects',{name:'Created after authorization',key:'FUTURE',default_ticket_type:'general'})).json().data;
 const bind=()=>f.app.inject({method:'POST',url:'/api/v1/local/agent/bind',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+saved!.credential},payload:{session_key:'CODEX_THREAD_ID:01900000-0000-7000-8000-000000000001',project_id:project.id,native_session_id:'01900000-0000-7000-8000-000000000001',cwd:'C:/work/project'}});
 const bound=await bind();assert.equal(bound.statusCode,200,bound.body);const session=bound.json().data;
 const who=await f.app.inject({url:'/api/v1/local/agent/whoami',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+session.token_secret}});assert.equal(who.statusCode,200,who.body);assert.equal(who.json().data.project.id,project.id);
 const native=(await f.read('/sessions/'+session.session_id)).json().data;assert.equal(native.thread_id,'01900000-0000-7000-8000-000000000001');
 status=await f.read('/local/codex-connection');const removed=await f.app.inject({method:'DELETE',url:'/api/v1/local/codex-connection',headers:{...f.headers,'idempotency-key':randomUUID(),'if-match':status.json().data.etag},payload:{reason:'User revoked Codex'}});assert.equal(removed.statusCode,200,removed.body);
 assert.equal((await bind()).statusCode,401);assert.equal((await f.app.inject({url:'/api/v1/local/agent/whoami',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+session.token_secret}})).statusCode,401);
});

test('disabled agent is not silently replaced',async t=>{
 const f=await localFixture(t,Date.now,undefined,{codexConnection:{verifyAccess:async()=>true,detect:()=>({binary:'C:/Codex/codex.exe',version:'test',auth:'unknown'}),saveAuthorization:()=>{},installSkill:()=>{}}});
 let status=(await f.read('/local/codex-connection')).json().data;let r=await f.write('POST','/local/codex-connection',{confirm_all_projects:true},status.etag);assert.equal(r.statusCode,200,r.body);const agent=(await f.read('/agents/'+r.json().data.agent_id)).json().data;
 await f.write('PATCH','/agents/'+agent.id,{disabled:true},agent.etag);status=(await f.read('/local/codex-connection')).json().data;r=await f.write('POST','/local/codex-connection',{confirm_all_projects:true},status.etag);assert.equal(r.statusCode,403,r.body);assert.equal(r.json().error.code,'AGENT_DISABLED');assert.equal(f.store.db.prepare('SELECT count(*) n FROM agents').get()!.n,1);
});

test('missing Codex is reported without installing or creating an authorization',async t=>{
 let writes=0;const f=await localFixture(t,Date.now,undefined,{codexConnection:{verifyAccess:async()=>true,detect:()=>({binary:null,version:null,auth:'unknown'}),saveAuthorization:()=>{writes++;},installSkill:()=>{writes++;}}});
 const status=(await f.read('/local/codex-connection')).json().data;const r=await f.write('POST','/local/codex-connection',{confirm_all_projects:true},status.etag);assert.equal(r.statusCode,409,r.body);assert.equal(r.json().error.code,'CODEX_NOT_FOUND');assert.equal(writes,0);
});

test('database publication failure rolls back the prepared native authorization',async t=>{
 let saved='previous encrypted profile';const f=await localFixture(t,Date.now,undefined,{codexConnection:{verifyAccess:async()=>true,detect:()=>({binary:'C:/Codex/codex.exe',version:'test',auth:'authenticated'}),installSkill:()=>{},saveAuthorization:value=>{const before=saved;saved=value.credential;return ()=>{saved=before;};}}});
 f.store.db.exec("CREATE TRIGGER reject_connection BEFORE INSERT ON local_agent_connections BEGIN SELECT RAISE(ABORT,'INJECTED_FAILURE'); END;");const status=(await f.read('/local/codex-connection')).json().data;
 const result=await f.write('POST','/local/codex-connection',{confirm_all_projects:true},status.etag);assert.equal(result.statusCode,503,result.body);assert.equal(saved,'previous encrypted profile');assert.equal(f.store.db.prepare('SELECT count(*) n FROM agent_tokens').get()!.n,0);assert.equal((await f.read('/local/codex-connection')).json().data.connected,false);
});

test('lost local profile does not hide an authorization that still needs global revocation',async t=>{
 let ready=true;const f=await localFixture(t,Date.now,undefined,{codexConnection:{verifyAccess:async()=>true,detect:()=>({binary:'owned',version:'test',auth:'authenticated'}),saveAuthorization:()=>{},installSkill:()=>{},profileReady:()=>ready}});
 let status=(await f.read('/local/codex-connection')).json().data;await f.write('POST','/local/codex-connection',{confirm_all_projects:true},status.etag);ready=false;status=(await f.read('/local/codex-connection')).json().data;assert.equal(status.connected,false);assert.equal(status.authorized,true);
 const revoked=await f.app.inject({method:'DELETE',url:'/api/v1/local/codex-connection',headers:{...f.headers,'idempotency-key':randomUUID(),'if-match':status.etag},payload:{reason:'User revoked remaining authorization'}});assert.equal(revoked.statusCode,200,revoked.body);assert.equal(revoked.json().data.authorized,false);
});

test('connected requires a detected logged-in CLI and a real read-only access check',async t=>{
 let binary:string|null='owned',auth:'authenticated'|'auth_required'='authenticated',verified=false,checks=0;const f=await localFixture(t,Date.now,undefined,{codexConnection:{detect:()=>({binary,version:'test',auth}),installSkill:()=>{},saveAuthorization:()=>{},verifyAccess:async()=>{checks++;return verified;}}});let status=(await f.read('/local/codex-connection')).json().data;const saved=await f.write('POST','/local/codex-connection',{confirm_all_projects:true},status.etag);assert.equal(saved.json().data.connected,false,'Saved authorization is not yet a verified connection');status=(await f.read('/local/codex-connection')).json().data;assert.equal(status.authorized,true);assert.equal(status.connected,false);verified=true;status=(await f.read('/local/codex-connection')).json().data;assert.equal(status.connected,true);assert.ok(checks>0);binary=null;assert.equal((await f.read('/local/codex-connection')).json().data.connected,false);binary='owned';auth='auth_required';assert.equal((await f.read('/local/codex-connection')).json().data.connected,false);
});
