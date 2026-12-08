import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {commandFixture} from './command-fixture.ts';

test('public CLI completes a general ticket across fresh processes and preserves protocol authority', {skip:process.platform!=='win32'},async t=>{
  const f=await commandFixture(t),id=f.ticket.id;
  await f.cmd('context',id);
  const claimed=await f.cmd('claim',id);
  assert.equal(claimed.session_id,f.session.id);
  await f.cmd('context',id);
  const started=await f.cmd('start',id,'--host','fixture','--workspace','logical','--checks','Explicit fixture check');
  assert.equal(started.ticket.state,'in_progress');
  const execution=started.execution.id;
  await f.cmd('progress',execution,'--from-file',f.file({summary:'Meaningful progress'}));
  const completed=await f.cmd('complete',execution,'--from-file',f.file({summary:'Done with evidence',acceptance_results:[{id:'AC',status:'pass',evidence:'Fixture proof'}],result:{body:'Fixture result',artifact_refs:[],tests:[],unverified:[],handoff_summary:'Verified'}}));
  assert.equal(completed.ticket.state,'done');
  assert.equal(completed.execution.id,execution);
  const confirmations=(await f.read('/tickets/'+id+'/completions')).json().data;
  assert.equal(confirmations.length,1);
  assert.notEqual(confirmations[0].integration_state,'confirmed_merged');
  const parent=await fetch(f.origin+'/api/v1/tickets/'+id+'/claim',{method:'POST',headers:{authorization:'Bearer '+f.parent.token_secret,origin:f.origin,'content-type':'application/json','idempotency-key':randomUUID()},body:'{}'});
  assert.equal(parent.status,403);
  const missingOrigin=await fetch(f.origin+'/api/v1/tickets/'+id+'/claim',{method:'POST',headers:{authorization:'Bearer '+f.credential.token_secret,'content-type':'application/json'},body:'{}'});
  assert.equal(missingOrigin.status,403);
  await assert.rejects(f.cmd('progress',execution,'--from-file',f.file({summary:'Override',expected_assignment_epoch:999})));
});

test('code start requires the complete caller-supplied repository report', {skip:process.platform!=='win32'},async t=>{
  const f=await commandFixture(t);
  const current=(await f.read('/projects/'+f.project.id)).json().data;
  const project=(await f.write('PATCH','/projects/'+f.project.id,{repository:{canonical_url:'https://github.com/example/repo.git',integration_branch:'main'}},current.etag)).json().data;
  const draft=(await f.write('POST','/projects/'+f.project.id+'/specs',{title:'Code spec',body:'Code proof'})).json().data;
  await f.write('POST','/specs/'+draft.id+'/publish',{change_note:'Code'},draft.etag);
  const created=(await f.write('POST','/projects/'+f.project.id+'/tickets',{title:'Code work',type:'code',definition:{...f.definition,spec_ids:[draft.id]},completion_gate:'work_completed',priority:'P2'})).json().data;
  const prepared=await f.write('POST','/tickets/'+created.id+'/transition',{action:'prepare'},created.etag);
  assert.equal(prepared.statusCode,200,prepared.body);
  await f.cmd('context',created.id);await f.cmd('claim',created.id);await f.cmd('context',created.id);
  await assert.rejects(f.cmd('start',created.id,'--host','fixture','--workspace','code','--checks','Missing repository report'));
  const report={host_label:'fixture',workspace_label:'code',workspace_mode:'filesystem',repository_id:project.repository.id,repository_identity_match:true,branch:'feature',base_commit:'a'.repeat(40),dirty:false,dependency_checks:[],checks_summary:'Repository and dependencies checked'};
  const started=await f.cmd('start',created.id,'--from-file',f.file(report));
  assert.equal(started.ticket.state,'in_progress');
});
