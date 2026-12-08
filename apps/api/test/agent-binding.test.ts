import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
import {buildLocalApp} from '../src/local/app.ts';
import {readFileSync} from 'node:fs';
import {agentBindingSchema} from '../src/local/agent-binding.ts';

test('one AI authorization automatically binds isolated sessions and audits headless writes',async t=>{
  let now=Date.now();const f=await localFixture(t,()=>now);
  const project=(await f.write('POST','/projects',{name:'Auto',key:'AUTO',default_ticket_type:'general'})).json().data;
  const agent=(await f.write('POST','/agents',{name:'Local AI'})).json().data;
  const parent=(await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:project.id,scopes:['read','plan:write']}]})).json().data;
  const bind=(session_key:string,secret=parent.token_secret,extra:object={})=>f.app.inject({method:'POST',url:'/api/v1/local/agent/bind',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+secret},payload:{session_key,...extra}});
  const first=await bind('conversation-a');assert.equal(first.statusCode,200,first.body);
  const a=first.json().data;assert.match(a.token_secret,/^acs_[a-f0-9]{64}$/);
  const b=(await bind('conversation-b')).json().data;
  assert.notEqual(a.session_id,b.session_id);
  assert.deepEqual((await bind('conversation-a')).json().data,a);
  const who=await f.app.inject({url:'/api/v1/local/agent/whoami',headers:{host:f.headers.host,authorization:'Bearer '+a.token_secret}});
  assert.equal(who.statusCode,200);assert.equal(who.json().data.session.id,a.session_id);
  const write=await f.app.inject({method:'POST',url:`/api/v1/projects/${project.id}/tickets`,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+a.token_secret,'idempotency-key':randomUUID(),'x-planning-reason':encodeURIComponent('User requested work')},payload:{title:'Automatic session',type:'general',definition:{description:'Work',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'}});
  assert.equal(write.statusCode,201,write.body);
  const audit=f.store.db.prepare("SELECT payload FROM hierarchy_events WHERE object_id=? AND action='ticket.created'").get(write.json().data.id)!;
  assert.equal(JSON.parse(String(audit.payload)).session_id,a.session_id);
  assert.equal((await bind('other',a.token_secret)).statusCode,403);
  assert.equal((await bind('other',parent.token_secret,{project_id:randomUUID()})).statusCode,404);
  for(const path of ['/workspace/export',`/projects/${project.id}/export`,`/projects/${project.id}/export?format=markdown`]){
    const exported=await f.read(path);assert.equal(exported.statusCode,200,exported.body);
    assert.ok(!exported.body.includes('automatic_binding_key'));assert.ok(!exported.body.includes(a.token_secret));
  }
  for(const table of ['idempotency','identity_events','collaboration_sessions','session_credentials']){
    const records=JSON.stringify(f.store.db.prepare('SELECT * FROM '+table).all());
    assert.ok(!records.includes(a.token_secret));assert.ok(!records.includes('conversation-a'));
  }
  // Neither app restart nor a gap beyond the old 90-day limit requires reauthorization.
  now+=100*86400000;
  const renewed=await bind('conversation-a');assert.equal(renewed.statusCode,200,renewed.body);
  assert.equal(renewed.json().data.session_id,a.session_id);
  const restarted=buildLocalApp({store:f.store,pairingCode:'f'.repeat(64),testPort:3210,clock:()=>now});t.after(()=>restarted.close());
  const afterRestart=await restarted.inject({method:'POST',url:'/api/v1/local/agent/bind',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+parent.token_secret},payload:{session_key:'conversation-a'}});
  assert.equal(afterRestart.statusCode,200,afterRestart.body);assert.deepEqual(afterRestart.json().data,renewed.json().data);
  // Simulate reopening the owner app after the long unattended interval.
  f.store.db.prepare('UPDATE owner_sessions SET created_at=?,last_seen_at=?').run(now,now);
  assert.equal((await f.write('POST',`/tokens/${parent.id}/revoke`,{reason:'Withdraw AI access'},parent.etag)).statusCode,200);
  assert.equal((await bind('conversation-c')).statusCode,401);
  assert.equal((await f.app.inject({url:'/api/v1/local/agent/whoami',headers:{host:f.headers.host,authorization:'Bearer '+renewed.json().data.token_secret}})).statusCode,401);
});

test('binding rechecks grants after body wait inside its transaction',async t=>{
  let removeGrant=()=>{};
  const f=await localFixture(t,Date.now,app=>app.addHook('preParsing',async(request,_reply,payload)=>{if(request.headers['x-test-inflight'])removeGrant();return payload;}));
  const p=(await f.write('POST','/projects',{name:'Grant timing',key:'GRANTTIME',default_ticket_type:'general'})).json().data;
  const a=(await f.write('POST','/agents',{name:'AI'})).json().data;
  const token=(await f.write('POST',`/agents/${a.id}/tokens`,{project_grants:[{project_id:p.id,scopes:['read']}]})).json().data;
  removeGrant=()=>{f.store.db.prepare('DELETE FROM token_grants WHERE token_id=?').run(token.id);};
  const r=await f.app.inject({method:'POST',url:'/api/v1/local/agent/bind',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+token.token_secret,'x-test-inflight':'yes'},payload:{project_id:p.id,session_key:'revoked-in-flight'}});
  assert.equal(r.statusCode,404,r.body);
  assert.equal(f.store.db.prepare('SELECT count(*) n FROM collaboration_sessions').get()!.n,0);
});

test('automatic binding contract uses the strict documented request and existing secret response',()=>{
  const contract=JSON.parse(readFileSync(new URL('../../../AI-Collaboration-Board-Docs/contracts/openapi.json',import.meta.url),'utf8'));
  assert.deepEqual(contract.components.schemas.AgentBindingRequest,agentBindingSchema);
  assert.equal(contract.paths['/local/agent/bind'].post.responses['200'].content['application/json'].schema.$ref,'#/components/schemas/SessionCredentialResponse');
});

test('automatic binding keeps project selection explicit and honors child revocation and disabled AI',async t=>{
  const f=await localFixture(t);
  const p=[];for(const key of ['ONE','TWO'])p.push((await f.write('POST','/projects',{name:key,key,default_ticket_type:'general'})).json().data);
  const a=(await f.write('POST','/agents',{name:'AI'})).json().data;
  const token=(await f.write('POST',`/agents/${a.id}/tokens`,{project_grants:p.map(project=>({project_id:project.id,scopes:['read']}))})).json().data;
  const bind=(extra:object={})=>f.app.inject({method:'POST',url:'/api/v1/local/agent/bind',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+token.token_secret},payload:{session_key:'native-session',...extra}});
  assert.equal((await bind()).statusCode,409);
  const r=await bind({project_id:p[0].id});assert.equal(r.statusCode,200,r.body);const c=r.json().data;
  const credentials=(await f.read(`/sessions/${c.session_id}/credentials`)).json().data;
  await f.write('POST',`/session-credentials/${c.id}/revoke`,{reason:'End access'},credentials[0].etag);
  assert.equal((await bind({project_id:p[0].id})).statusCode,401);
  assert.equal((await bind({project_id:p[1].id})).statusCode,200);
  await f.write('PATCH',`/agents/${a.id}`,{disabled:true},a.etag);
  assert.equal((await bind({project_id:p[1].id})).statusCode,403);
});
