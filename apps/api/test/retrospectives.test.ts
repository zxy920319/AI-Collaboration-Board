import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {retrospectiveSchemas} from '../src/local/retrospective-schema.ts';
import {localFixture} from './local-fixture.ts';
import {migrate, migrations} from '../src/local/store.ts';

async function fixture(t:any) {
  const f = await localFixture(t);
  const project = (await f.write('POST', '/projects', {name:'Retro',key:'RETRO',default_ticket_type:'general'})).json().data;
  let instruction=(await f.read('/projects/'+project.id+'/instruction')).json().data;
  instruction=(await f.write('PATCH','/projects/'+project.id+'/instruction',{body:'Current rules'},instruction.etag)).json().data;
  await f.write('POST','/projects/'+project.id+'/instruction/publish',{change_note:'v1'},instruction.etag);
  async function card(title:string,parent_ticket_id:string|null=null) {
    const r=await f.write('POST','/projects/'+project.id+'/tickets',{title,parent_ticket_id,type:'general',
      definition:{description:title,scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},
      completion_gate:'work_completed',priority:'P2'});
    assert.equal(r.statusCode,201,r.body);return r.json().data;
  }
  const parent=await card('Original work'),child=await card('Child evidence',parent.id),unrelated=await card('Outside subtree');
  const path='/projects/'+project.id+'/retrospectives';
  const input={scope:'ticket',ticket_id:parent.id,node_id:null,title:'Work review',body:'\nOriginal report <script>kept as text</script>',
    source_ids:[child.id],unknowns:['External chat not supplied'],user_instruction:'User explicitly requested this work review'};
  return {...f,project,parent,child,unrelated,path,input};
}

test('explicit retrospective records have one scope identity, source-labelled provenance and no task/context/provider effects',async t=>{
  const f=await fixture(t),before=(await f.read('/tickets/'+f.parent.id)).json().data;
  const prepared=await f.write('POST','/tickets/'+f.parent.id+'/transition',{action:'prepare'},before.etag);
  assert.equal(prepared.statusCode,200,prepared.body);
  const task=(await f.read('/tickets/'+f.parent.id)).json().data,context=(await f.read('/tickets/'+task.id+'/context')).json().data;
  const key=randomUUID(),created=await f.write('POST',f.path,f.input,undefined,key);
  assert.equal(created.statusCode,201,created.body);
  const retro=created.json().data;assert.equal(retro.body,f.input.body);assert.equal(retro.provenance.source,'owner_confirmed');
  assert.equal(retro.provenance.actor_id,f.store.identity.owner_id);assert.equal(retro.provenance.session_id,null);
  const replay=await f.write('POST',f.path,f.input,undefined,key);assert.equal(replay.json().data.id,retro.id);
  const duplicate=await f.write('POST',f.path,f.input);assert.equal(duplicate.statusCode,409,duplicate.body);assert.equal(duplicate.json().error.code,'RETROSPECTIVE_OPEN');
  const listed=await f.read(f.path);assert.equal(listed.statusCode,200,listed.body);assert.deepEqual(listed.json().data.map((r:any)=>r.id),[retro.id]);
  assert.equal(Object.hasOwn(listed.json().data[0],'body'),false,'root index references the unique detail instead of copying report bodies');
  assert.deepEqual((await f.read('/retrospectives/'+retro.id)).json().data,retro);
  assert.deepEqual((await f.read('/tickets/'+task.id)).json().data,task);
  assert.deepEqual((await f.read('/tickets/'+task.id+'/context')).json().data,context);
  assert.equal(f.store.db.prepare('SELECT count(*) n FROM provider_effects').get()!.n,0);
  const activity=(await f.read('/projects/'+f.project.id+'/activity')).json().data;
  assert.ok(activity.some((event:any)=>event.object_id===retro.id&&event.kind==='retrospective.created'));
});

test('zero-output can close with a minimal receipt, retains immutable history and permits an explicit later review',async t=>{
  const f=await fixture(t),created=await f.write('POST',f.path,{...f.input,body:'',source_ids:[],unknowns:[]});
  assert.equal(created.statusCode,201,created.body);const r=created.json().data;
  const empty=await f.write('PATCH','/retrospectives/'+r.id,{state:'recorded',body:'',receipt:''},r.etag);assert.equal(empty.statusCode,422,empty.body);
  const recorded=await f.write('PATCH','/retrospectives/'+r.id,{state:'recorded',body:'',receipt:'No useful new improvement; existing delivery evidence retained.'},r.etag);
  assert.equal(recorded.statusCode,200,recorded.body);assert.equal(recorded.json().data.body,'');assert.equal(recorded.json().data.state,'recorded');
  const history=await f.read('/retrospectives/'+r.id+'/revisions');assert.equal(history.statusCode,200,history.body);
  assert.equal(history.json().data.length,2);assert.equal(history.json().data[0].record.state,'draft');
  assert.throws(()=>f.store.db.prepare('UPDATE retrospective_revisions SET record=? WHERE retro_id=?').run('{}',r.id));
  const late=await f.write('PATCH','/retrospectives/'+r.id,{body:'Change a closed record'},recorded.json().data.etag);assert.equal(late.statusCode,409,late.body);
  assert.equal((await f.write('POST',f.path,f.input)).statusCode,201);
  assert.equal(f.store.db.prepare('SELECT count(*) n FROM tickets').get()!.n,3);
});

test('source validation rejects unrelated/foreign/made-up evidence and forged provenance without creating a record',async t=>{
  const f=await fixture(t),foreign=(await f.write('POST','/projects',{name:'Other',key:'OTHER',default_ticket_type:'general'})).json().data;
  const node=(await f.write('POST','/projects/'+foreign.id+'/nodes',{title:'Foreign board'})).json().data;
  for(const id of [f.unrelated.id,node.id,randomUUID()]){const r=await f.write('POST',f.path,{...f.input,source_ids:[id]});assert.equal(r.statusCode,404,r.body);}
  const scope=await f.write('POST',f.path,{...f.input,ticket_id:null,scope:'board',node_id:node.id});assert.equal(scope.statusCode,404,scope.body);
  const forged=await f.write('POST',f.path,{...f.input,provenance:{source:'owner_confirmed'}});assert.equal(forged.statusCode,400,forged.body);
  assert.deepEqual((await f.read(f.path)).json().data,[]);
});

test('ETag conflicts and scope archive preserve original revision, body and pending receipt',async t=>{
  const f=await fixture(t),created=await f.write('POST',f.path,f.input);assert.equal(created.statusCode,201,created.body);const retro=created.json().data;
  const updated=await f.write('PATCH','/retrospectives/'+retro.id,{body:'\nUpdated exact report',unknowns:['Missing execution log']},retro.etag);
  assert.equal(updated.statusCode,200,updated.body);
  const stale=await f.write('PATCH','/retrospectives/'+retro.id,{body:'Stale overwrite'},retro.etag);assert.equal(stale.statusCode,412,stale.body);
  const task=(await f.read('/tickets/'+f.parent.id)).json().data;
  const archived=await f.write('PATCH','/tickets/'+f.parent.id,{archived:true},task.etag);assert.equal(archived.statusCode,200,archived.body);
  const write=await f.write('PATCH','/retrospectives/'+retro.id,{state:'recorded',receipt:'Close'},updated.json().data.etag);assert.equal(write.statusCode,409,write.body);
  assert.equal((await f.read('/retrospectives/'+retro.id)).json().data.body,'\nUpdated exact report');
  assert.equal((await f.read('/retrospectives/'+retro.id+'/revisions')).json().data.length,2);
});

test('root and classification boards have separate open scopes and bounded current-state cursors',async t=>{
  const f=await fixture(t),node=(await f.write('POST','/projects/'+f.project.id+'/nodes',{title:'Board'})).json().data;
  for(const input of [f.input,{...f.input,scope:'board',ticket_id:null},{...f.input,scope:'board',ticket_id:null,node_id:node.id}])assert.equal((await f.write('POST',f.path,{...input,source_ids:[]})).statusCode,201);
  const first=(await f.read(f.path+'?limit=1')).json();assert.ok(first.page.next_cursor);assert.equal(first.data.length,1);
  const second=await f.read(f.path+'?limit=1&cursor='+first.page.next_cursor);assert.equal(second.statusCode,200,second.body);
  assert.notEqual(second.json().data[0].id,first.data[0].id);
  const scoped=await f.read(f.path+'?node_id='+node.id);assert.equal(scoped.json().data.length,1);
  await f.write('PATCH','/retrospectives/'+first.data[0].id,{body:'Changed'},first.data[0].etag);
  assert.equal((await f.read(f.path+'?limit=1&cursor='+first.page.next_cursor)).statusCode,409);
});

test('session API may explicitly report a review within grants but cannot forge provenance, approve or escape its project',async t=>{
  const f=await fixture(t),agent=(await f.write('POST','/agents',{name:'External reviewer'})).json().data;
  const token=(await f.write('POST','/agents/'+agent.id+'/tokens',{project_grants:[{project_id:f.project.id,scopes:['read','plan:write']}]})).json().data;
  const session=(await f.write('POST','/projects/'+f.project.id+'/sessions',{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
  const credential=(await f.write('POST','/sessions/'+session.id+'/credentials',{token_id:token.id})).json().data;
  const send=(method:'GET'|'POST'|'PATCH',path:string,body?:object,etag?:string)=>f.app.inject({method,url:'/api/v1'+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+credential.token_secret,
    'idempotency-key':randomUUID(),'x-planning-reason':encodeURIComponent('User explicitly requested this scope review'),...(etag?{'if-match':etag}:{})},...(body?{payload:body}:{})});
  const missing=await send('POST',f.path,{...f.input,user_instruction:'  '});assert.equal(missing.statusCode,422,missing.body);
  const created=await send('POST',f.path,f.input);assert.equal(created.statusCode,201,created.body);const retro=created.json().data;
  assert.equal(retro.provenance.source,'session_reported');assert.equal(retro.provenance.session_id,session.id);assert.equal(retro.provenance.actor_id,agent.id);
  const updated=await send('PATCH','/retrospectives/'+retro.id,{body:'Session explicitly returned its findings'},retro.etag);assert.equal(updated.statusCode,200,updated.body);
  const second=await f.write('POST',f.path,{...f.input,scope:'board',ticket_id:null,source_ids:[]});assert.equal(second.statusCode,201,second.body);
  const cursor=(await f.read(f.path+'?limit=1')).json().page.next_cursor;assert.ok(cursor);
  assert.equal((await send('GET',f.path+'?limit=1&cursor='+cursor)).statusCode,409,'owner cursor must not transfer to a session');
  const approval=await send('PATCH','/retrospectives/'+retro.id,{approved:true},updated.json().data.etag);assert.ok([400,403].includes(approval.statusCode),approval.body);
  const foreign=(await f.write('POST','/projects',{name:'Foreign',key:'FOREIGN',default_ticket_type:'general'})).json().data;
  assert.equal((await send('GET','/projects/'+foreign.id+'/retrospectives')).statusCode,404);
  const ownerPage=(await f.read(f.path+'?limit=1')).json();
  assert.equal((await send('GET','/retrospectives/'+retro.id)).statusCode,200);
  const revoked=await f.write('POST','/session-credentials/'+credential.id+'/revoke',{reason:'End access'},credential.etag);assert.equal(revoked.statusCode,200,revoked.body);
  assert.equal((await send('GET','/retrospectives/'+retro.id)).statusCode,401);
  assert.equal(ownerPage.data.length,1);
});

test('retrospective migration25 is atomic and never rewrites migrations1–24',()=>{
  const db=new DatabaseSync(':memory:');try{migrate(db,migrations.slice(0,24));const prior=db.prepare('SELECT * FROM schema_migrations').all();assert.ok(migrations[24]);
    assert.throws(()=>migrate(db,[...migrations.slice(0,24),{version:25,sql:migrations[24]!.sql+'; INSERT INTO missing_retro_fault VALUES(1);'}]));
    assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,24);assert.deepEqual(db.prepare('SELECT * FROM schema_migrations').all(),prior);
    migrate(db,migrations.slice(0,25));assert.deepEqual(db.prepare('SELECT * FROM schema_migrations WHERE version<=24').all(),prior);
  }finally{db.close();}
});

test('record-layer runtime schemas match the documented strict contracts including body-free summaries',()=>{
 const documented=JSON.parse(readFileSync(new URL('../../../AI-Collaboration-Board-Docs/contracts/openapi.json',import.meta.url),'utf8')).components.schemas;
 function convert(value:any):any{return Array.isArray(value)?value.map(convert):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([key,v])=>[key,key==='$ref'?'#/components/schemas/'+String(v).slice(0,-1):convert(v)])):value;}
 for(const [name,schema]of Object.entries(retrospectiveSchemas))assert.deepEqual(documented[name],convert(schema),name);
});
