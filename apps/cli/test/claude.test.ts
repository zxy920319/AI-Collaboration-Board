import assert from 'node:assert/strict';
import {test} from 'node:test';
import {join} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {commandFixture} from './command-fixture.ts';
import {participant} from './participant-fixture.ts';
// @ts-ignore Installer is a shared ESM entry.
import {installSkill} from '../../../integrations/install-skill.mjs';

test('Claude profile reads current real API context independently without starting work', {skip:process.platform!=='win32'},async t=>{
  const f=await commandFixture(t);
  const draft=(await f.write('POST','/projects/'+f.project.id+'/specs',{title:'Claude automation',body:'Exact current spec'})).json().data;
  await f.write('POST','/specs/'+draft.id+'/publish',{change_note:'Automation'},draft.etag);
  await f.write('PATCH','/tickets/'+f.ticket.id,{definition:{...f.definition,spec_ids:[draft.id]}},f.ticket.etag);
  // DPAPI setup is synchronous; keep the in-process HTTP fixture responsive.
  const clients=[];
  for(const profile of ['claude','dsh','antigravity'])clients.push(await participant(f,profile));
  const workspace=join(f.root,'claude-workspace');mkdirSync(workspace);
  assert.ok(readFileSync(installSkill('claude',workspace),'utf8').includes('--profile $env:WITCHUP_PROFILE status'));
  for(const client of clients) {
    const status=await client.cmd('status');assert.equal(status.session.id,client.session.id);
  }
  const context=await clients[0]!.cmd('context',f.ticket.id);
  assert.equal(context.content.ticket.id,f.ticket.id);
  assert.equal(context.content.instruction.body,'Fixture requirements');
  assert.ok(JSON.stringify(context.content).includes('Exact current spec'));
  const ticket=(await f.read('/tickets/'+f.ticket.id)).json().data;
  assert.equal(ticket.state,'todo');assert.equal(ticket.session_id,null);
  assert.equal((await f.read('/tickets/'+f.ticket.id+'/executions')).json().data.length,0);
  assert.equal(new Set(clients.map(c=>c.session.id)).size,3);
});

test('Claude profile completes explicit lifecycle and independent revocation without a Claude installation', {skip:process.platform!=='win32'},async t=>{
  const events:{method:string;path:string;status:number}[]=[];
  const f=await commandFixture(t,app=>app.addHook('onResponse',async(request,reply)=>{
    events.push({method:request.method,path:request.url,status:reply.statusCode});
  }));
  const claude=await participant(f,'claude'),dsh=await participant(f,'dsh'),agy=await participant(f,'antigravity');
  const id=f.ticket.id;
  await claude.cmd('context',id);await claude.cmd('claim',id);await claude.cmd('context',id);
  const started=await claude.cmd('start',id,'--host','fixture','--workspace','logical','--checks','Explicit automation verification');
  const execution=started.execution.id;
  assert.equal(started.ticket.session_id,claude.session.id);
  await claude.cmd('progress',execution,'--from-file',f.file({summary:'Automation reached execution'}));
  await claude.cmd('block',execution,'--from-file',f.file({reason:'Owner decision required',unblock_condition:'Owner publishes requirements',next_step:'Read and explicitly acknowledge new requirements'}));
  let instruction=(await f.read(f.instruction)).json().data;
  instruction=(await f.write('PATCH',f.instruction,{body:'Owner explicitly approved the isolated automated test. Verify current revision before resume.'},instruction.etag)).json().data;
  await f.write('POST',f.instruction+'/publish',{change_note:'Owner decision'},instruction.etag);
  await assert.rejects(claude.cmd('resume',execution),(error:any)=>JSON.parse(error.stdout).status===412);
  const context=await claude.cmd('context',id),current=context.content.instruction;
  assert.equal(current.revision,2);assert.ok(current.body.includes('Owner explicitly approved'));
  await claude.cmd('instruction-ack',f.project.id,'--revision',String(current.revision),'--sha256',current.sha256);
  await claude.cmd('ack',execution,'--from-file',f.file({host_label:'fixture',workspace_label:'logical',workspace_mode:'logical',checks_summary:'Reviewed exact owner decision revision 2 and explicitly confirmed'}));
  await claude.cmd('resume',execution);
  await claude.cmd('progress',execution,'--from-file',f.file({summary:'Verified current owner decision and resumed'}));
  const completed=await claude.cmd('complete',execution,'--from-file',f.file({summary:'Automated Claude profile acceptance; real client waived by user',acceptance_results:[{id:'AC',status:'pass',evidence:'Actual API claim/start/block/412/instruction-ack/execution-ack/resume/progress/complete'}],result:{body:'Automated public CLI proof',artifact_refs:[],tests:[],unverified:['Real Claude Code client explicitly waived by user; no installation or login'],handoff_summary:'Not merged or deployed'}}));
  assert.equal(completed.ticket.state,'done');assert.equal(completed.ticket.session_id,claude.session.id);
  assert.equal(completed.execution.id,execution);
  assert.equal((await f.read('/tickets/'+id+'/completions')).json().data.length,1);
  await assert.rejects(claude.cmd('progress',execution,'--from-file',f.file({summary:'Ended execution must not write'})));
  await f.write('POST','/session-credentials/'+claude.credential.id+'/revoke',{reason:'Independent revocation'},claude.credential.etag);
  await assert.rejects(claude.cmd('status'),(error:any)=>JSON.parse(error.stdout).status===401);
  for(const other of [dsh,agy]) {
    assert.equal((await other.cmd('status')).session.id,other.session.id);
    assert.equal((await other.cmd('context',id)).content.ticket.id,id);
  }
  const record={kind:'automated-public-CLI',real_claude_client:'explicitly waived by user on 2026-12-08',observed_at:new Date().toISOString(),project_id:f.project.id,ticket_id:id,session_id:claude.session.id,execution_id:execution,final_state:'done',revoked_status:401,other_profiles_readable:true,request_count:events.length};
  const text=JSON.stringify(record,null,2);
  for(const client of [claude,dsh,agy])assert.ok(!text.includes(client.credential.token_secret));
  if(process.env.ACB_ACCEPTANCE_EVIDENCE)writeFileSync(process.env.ACB_ACCEPTANCE_EVIDENCE,text+'\n');
});
