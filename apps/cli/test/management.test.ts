import {execFile,type ChildProcess} from 'node:child_process';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runCommand} from '../src/commands.ts';
import {useProfile} from '../src/profile.ts';
import {commandFixture} from './command-fixture.ts';

test('public management CLI preserves pagination, draft versions and readback across fresh processes',{skip:process.platform!=='win32'},async t=>{
  const f=await commandFixture(t),project=f.project.id;
  const capabilities=await f.cmd('manage',project,'--capabilities');
  assert.equal(capabilities.find((v:any)=>v.operation==='spec.create').authorized,true);
  assert.equal(capabilities.find((v:any)=>v.operation==='instruction.publish').authorized,false);
  const manage=(input:object)=>f.cmd('manage',project,'--from-file',f.file(input));
  const created=await manage({operation:'spec.create',body:{title:'CLI draft',body:'Original'},reason:'User requested draft'});
  assert.equal(created.readback.draft_body,'Original');assert.equal(created.readback_matches,true);
  const spec=created.readback;
  const saved=await manage({operation:'spec.update',id:spec.id,etag:spec.etag,body:{body:'Changed'},reason:'User requested edit'});
  assert.equal(saved.readback.draft_body,'Changed');
  await assert.rejects(manage({operation:'spec.update',id:spec.id,etag:spec.etag,body:{body:'Stale'},reason:'Stale test'}));
  const published=await manage({operation:'spec.publish',id:spec.id,etag:saved.readback.etag,body:{change_note:'Approved'},reason:'User requested publication'});
  assert.equal(published.readback.body,'Changed');
  const tools=await manage({operation:'tools.get'});
  const manifest=await manage({operation:'tools.update',etag:tools.data.etag,body:{entries:[]},reason:'User requested manifest'});
  assert.equal(manifest.readback_matches,true);
  const list=await manage({operation:'spec.list',query:{limit:'1'}});
  assert.ok(Array.isArray(list.data));assert.equal(typeof list.page.has_more,'boolean');
  const node=await manage({operation:'node.create',body:{title:'Headless node'},reason:'User requested node'});
  const archived=await manage({operation:'node.update',id:node.result.id,etag:node.result.etag,body:{archived:true},reason:'User requested archive'});
  assert.equal(archived.readback.archived,true);
  await assert.rejects(manage({operation:'instruction.publish',etag:'"bad"',body:{change_note:'Unauthorized'},reason:'Permission test'}));
});

test('a lost management response is replayed with the original key after process restart',{skip:process.platform!=='win32'},async t=>{
  let lose=true;
  const f=await commandFixture(t,app=>app.addHook('onSend',(request,reply,payload,done)=>{
    if(lose&&request.method==='POST'&&request.url.endsWith('/specs')&&request.headers.authorization&&reply.statusCode===201){lose=false;reply.code(400);done(null,'{');return;}
    done(null,payload);
  }));
  const project=f.project.id;
  await assert.rejects(f.cmd('manage',project,'--from-file',f.file({operation:'spec.create',body:{title:'Exactly once',body:'Persist before response'},reason:'User requested creation'})));
  await assert.rejects(f.cmd('ticket-update',f.ticket.id,'--from-file',f.file({title:'Blocked pending'}),'--reason','Wait for original request'));
  f.store.db.prepare('UPDATE token_grants SET scopes=? WHERE token_id=?').run(JSON.stringify(['read']),f.parent.id);
  await assert.rejects(f.cmd('manage',project,'--retry'));
  await assert.rejects(f.cmd('manage',project,'--from-file',f.file({operation:'spec.create',body:{title:'Duplicate forbidden',body:'No new key'},reason:'Pending must survive grant withdrawal'})));
  f.store.db.prepare('UPDATE token_grants SET scopes=? WHERE token_id=?').run(JSON.stringify(['read','plan:write']),f.parent.id);
  const result=await f.cmd('manage',project,'--retry');
  assert.equal(result.readback.title,'Exactly once');
  assert.equal(f.store.db.prepare('SELECT count(*) n FROM specs WHERE title=?').get('Exactly once')!.n,1);
  const read=await f.cmd('manage',project,'--from-file',f.file({operation:'spec.get',id:result.readback.id}));
  assert.equal(read.data.draft_body,'Persist before response');
});

test('management input validation rejects arbitrary routes and cross-project commands',{skip:process.platform!=='win32'},async t=>{
  const f=await commandFixture(t);
  await assert.rejects(f.cmd('manage',f.project.id,'--from-file',f.file({operation:'request',path:'/workspace/export'})));
  await useProfile(f.options,'fixture',undefined,async access=>{
    await assert.rejects(runCommand(access,['manage','00000000-0000-4000-8000-000000000000','--capabilities']),/PROJECT_IDENTITY_MISMATCH/);
  });
});

test('a process terminated after server commit retains the original management key through withdrawn rights',{skip:process.platform!=='win32'},async t=>{
  let child:ChildProcess|undefined,killed=false;
  const f=await commandFixture(t,app=>app.addHook('onSend',(request,reply,payload,done)=>{
    if(!killed&&child&&request.method==='POST'&&request.url.endsWith('/specs')&&request.headers.authorization&&reply.statusCode===201){killed=true;child.kill();reply.raw.destroy();}
    done(null,payload);
  }));
  const input=f.file({operation:'spec.create',body:{title:'Crash-safe creation',body:'Commit precedes client death'},reason:'User requested creation'});
  const crashed=await new Promise<boolean>(resolve=>{
    child=execFile(process.env.ACB_TEST_NODE??process.execPath,[process.env.ACB_TEST_CLI_ENTRY??'src/main.ts','--profile','fixture','manage',f.project.id,'--from-file',input],{cwd:new URL('..',import.meta.url),env:{...process.env,LOCALAPPDATA:f.root,WITCHUP_DATA_DIR:f.root,WITCHUP_AGENT_DIR:f.options.directory}},error=>resolve(!!error));
  });
  assert.equal(crashed,true);assert.equal(killed,true);
  f.store.db.prepare('UPDATE token_grants SET scopes=? WHERE token_id=?').run(JSON.stringify(['read']),f.parent.id);
  await assert.rejects(f.cmd('manage',f.project.id,'--retry'));
  await assert.rejects(f.cmd('manage',f.project.id,'--from-file',f.file({operation:'spec.create',body:{title:'Duplicate forbidden',body:'Must keep key'},reason:'Pending cannot be overwritten'})));
  f.store.db.prepare('UPDATE token_grants SET scopes=? WHERE token_id=?').run(JSON.stringify(['read','plan:write']),f.parent.id);
  const recovered=await f.cmd('manage',f.project.id,'--retry');
  assert.equal(recovered.delivery_confirmed,true);assert.equal(recovered.readback.title,'Crash-safe creation');
  assert.equal(f.store.db.prepare('SELECT count(*) n FROM specs WHERE title=?').get('Crash-safe creation')!.n,1);
});
