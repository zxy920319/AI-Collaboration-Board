import type {NativeBridgeInput} from '../src/local/native-browser.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {participantFixture} from './participant-fixture.ts';

test('read-only association links many tickets without claim, exposes only linked sessions and survives replay',async t=>{
 const f=await participantFixture(t),a=await f.card('First'),b=await f.card('Second');
 for(const c of [a,b]){const r=await f.post(0,'/tickets/'+c.id+'/sessions',{session_id:f.sessions[0].id});assert.equal(r.statusCode,201,r.body);}
 assert.equal((await f.read(0,'/tickets/'+a.id+'/sessions')).json().data.length,1);
 assert.equal((await f.read(0,'/tickets/'+b.id+'/sessions')).json().data[0].id,f.sessions[0].id);
 assert.equal((await f.read(0,'/tickets/'+a.id)).json().data.state,'todo');
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM executions').get()!.n,0);
 const denied=await f.post(0,'/tickets/'+a.id+'/sessions',{session_id:f.sessions[1].id});assert.equal(denied.statusCode,403);
});

test('handoff is user initiated, references SSOT and keeps incomplete facts and source gaps truthful',async t=>{
 const f=await participantFixture(t),a=await f.card('Traceable task');await f.post(0,'/tickets/'+a.id+'/sessions',{session_id:f.sessions[0].id});
 const before=(await f.ownerRead('/tickets/'+a.id)).json().data;
 const response=await f.write('POST','/tickets/'+a.id+'/session-handoff',{session_id:f.sessions[0].id});assert.equal(response.statusCode,200,response.body);const h=response.json().data;
 assert.ok(Date.parse(h.generated_at));assert.match(h.body,/Traceable task/);assert.match(h.body,/snapshot|快照/);assert.match(h.body,/skills|技能/);assert.ok(h.source_gaps.includes('ORIGINAL_TRANSCRIPT_NOT_IMPORTED'));assert.match(h.body,/context/);
 assert.deepEqual((await f.ownerRead('/tickets/'+a.id)).json().data,before);
 assert.equal((await f.write('POST','/tickets/'+a.id+'/session-handoff',{session_id:f.sessions[1].id})).statusCode,404);
 assert.equal((await f.post(0,'/tickets/'+a.id+'/session-handoff',{session_id:f.sessions[0].id})).statusCode,403);
 assert.equal((await f.write('POST','/sessions/'+f.sessions[1].id+'/open-original',{})).statusCode,404);
});

test('native history metadata preserves original directory and cannot expose unrelated sessions',async t=>{
 const f=await participantFixture(t),a=await f.card();const id='019b0000-0000-7000-8000-000000000001';
 f.store.db.prepare("UPDATE collaboration_sessions SET record=json_set(record,'$.thread_id',?,'$.native_cwd',?) WHERE id=?").run(id,'C:\\work\\original',f.sessions[0].id);
 await f.post(0,'/tickets/'+a.id+'/sessions',{session_id:f.sessions[0].id});const r=await f.ownerRead('/tickets/'+a.id+'/sessions');assert.equal(r.statusCode,200,r.body);const session=r.json().data[0];assert.equal(session.native_session_id,id);assert.equal(session.original_cwd,'C:\\work\\original');assert.equal(session.availability,'unknown');
 const open=await f.write('POST','/sessions/'+f.sessions[0].id+'/open-original',{});assert.equal(open.statusCode,503,open.body);assert.equal(open.json().error.code,'NATIVE_BRIDGE_UNAVAILABLE');
});

test('handoff scrubs credentials in synchronized facts and does not invent an unfinished result',async t=>{
 const f=await participantFixture(t),a=await f.card('Token acb_'+'a'.repeat(64));const started=await f.start(0,a.id);
 const r=await f.post(0,'/executions/'+started.execution.id+'/progress',{expected_assignment_epoch:started.ticket.assignment_epoch,summary:'password: owned private phrase'});assert.equal(r.statusCode,201,r.body);
 const h=(await f.write('POST','/tickets/'+a.id+'/session-handoff',{session_id:f.sessions[0].id})).json().data;
 assert.equal(h.body.includes('acb_'+'a'.repeat(64)),false);assert.equal(h.body.includes('owned private phrase'),false);assert.match(h.body,/in_progress/);assert.match(h.body,/redacted/);
});

test('session pagination expires when activity on this ticket changes despite unchanged session etags',async t=>{
 const f=await participantFixture(t),a=await f.card(),first=await f.start(0,a.id),second=await f.start(1,a.id);
 const page=(await f.ownerRead('/tickets/'+a.id+'/sessions?limit=1')).json();assert.ok(page.page.next_cursor);
 const r=await f.post(0,'/executions/'+first.execution.id+'/progress',{expected_assignment_epoch:first.ticket.assignment_epoch,summary:'New own-ticket activity'});assert.equal(r.statusCode,201,r.body);
 const stale=await f.ownerRead('/tickets/'+a.id+'/sessions?limit=1&cursor='+page.page.next_cursor);assert.equal(stale.statusCode,409,stale.body);
});

test('original-session opening resolves native metadata on the server and never accepts browser paths',async t=>{
 let input:NativeBridgeInput|undefined;const f=await participantFixture(t,{nativeBridge:async value=>{input=value;return {opened:true,availability:'opened',reason:null};}}),a=await f.card();
 const nativeId='019b0000-0000-7000-8000-000000000001';f.store.db.prepare("UPDATE collaboration_sessions SET record=json_set(record,'$.thread_id',?,'$.native_cwd',?) WHERE id=?").run(nativeId,'C:\\work\\original',f.sessions[0].id);await f.post(0,'/tickets/'+a.id+'/sessions',{session_id:f.sessions[0].id});
 const opened=await f.write('POST','/sessions/'+f.sessions[0].id+'/open-original',{});assert.equal(opened.statusCode,200,opened.body);assert.ok(input);assert.equal(input.name,'__witchupOpenSession');assert.deepEqual(input.args,[{sessionId:nativeId,cwd:'C:\\work\\original'}]);
 assert.equal((await f.write('POST','/sessions/'+f.sessions[0].id+'/open-original',{cwd:'other'})).statusCode,400);
 assert.equal((await f.post(0,'/sessions/'+f.sessions[0].id+'/open-original',{})).statusCode,403);
});

test('handoff retains this session native ID, next step, blockers and exact artifact references',async t=>{
 const f=await participantFixture(t),c=await f.card(),a=await f.start(0,c.id);f.store.db.prepare("UPDATE collaboration_sessions SET record=json_set(record,'$.thread_id',?,'$.native_cwd',?) WHERE id=?").run('019b0000-0000-7000-8000-000000000001','C:/owned/work',f.sessions[0].id);
 const progress=await f.post(0,'/executions/'+a.execution.id+'/progress',{expected_assignment_epoch:a.ticket.assignment_epoch,summary:'Verified partial output',next_step:'Check remaining integration',evidence:[{kind:'document',uri:'artifact:exact-output'}]});assert.equal(progress.statusCode,201,progress.body);const current=(await f.ownerRead('/tickets/'+c.id)).json().data;await f.post(0,'/executions/'+a.execution.id+'/block',{expected_assignment_epoch:current.assignment_epoch,reason:'Need user decision',unblock_condition:'User supplies repository target',next_step:'Recheck target after decision'},current.etag);
 const r=await f.write('POST','/tickets/'+c.id+'/session-handoff',{session_id:f.sessions[0].id});assert.equal(r.statusCode,200,r.body);for(const value of ['019b0000-0000-7000-8000-000000000001','Check remaining integration','artifact:exact-output','Need user decision','User supplies repository target','Recheck target after decision'])assert.ok(r.json().data.body.includes(value),value);
});
