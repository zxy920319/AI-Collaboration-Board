import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {openStore} from '../src/local/store.ts';
import {localFixture} from './local-fixture.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nativeWriteFixture as fixture} from './native-write-fixture.ts';

test('native binding creates only owned thread and caller writer assertion cannot bypass actual conflict',async t=>{const f=await fixture(t);const pick=await f.write('POST','/local/directories/pick',{purpose:'project',access:'read'});assert.equal(pick.statusCode,201,pick.body);const body={thread_id:null,directory_grant_id:pick.json().data.id,mode:'managed',single_writer_confirmed:true};f.setConflict(true);const conflict=await f.write('PATCH','/sessions/'+f.s.id+'/binding',body,f.s.etag);assert.equal(conflict.statusCode,409,conflict.body);assert.equal(f.calls.length,0);f.setConflict(false);const binding=await f.write('PATCH','/sessions/'+f.s.id+'/binding',body,f.s.etag);assert.equal(binding.statusCode,200,binding.body);assert.equal(binding.json().data.binding_mode,'managed');assert.equal(binding.json().data.capabilities.turn_start,true);const bad=await f.write('PATCH','/sessions/'+f.s.id+'/binding',{...body,thread_id:'arbitrary-desktop-thread'},binding.json().data.etag);assert.equal(bad.statusCode,409,bad.body);assert.equal(f.calls.length,1);});
test('send and provider reply validate current assignment/context and never auto-complete a ticket',async t=>{const f=await fixture(t),grant=(await f.write('POST','/local/directories/pick',{purpose:'project',access:'read_write'})).json().data;let session=(await f.write('PATCH','/sessions/'+f.s.id+'/binding',{thread_id:null,directory_grant_id:grant.id,mode:'managed',single_writer_confirmed:true},f.s.etag)).json().data;let instruction=(await f.read('/projects/'+f.p.id+'/instruction')).json().data;instruction=(await f.write('PATCH','/projects/'+f.p.id+'/instruction',{body:'Current requirements'},instruction.etag)).json().data;await f.write('POST','/projects/'+f.p.id+'/instruction/publish',{change_note:'v1'},instruction.etag);let card=(await f.write('POST','/projects/'+f.p.id+'/tickets',{title:'Discuss owned task',type:'general',definition:{description:'Discuss only',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})).json().data;card=(await f.write('POST','/tickets/'+card.id+'/transition',{action:'prepare'},card.etag)).json().data;let context=(await f.read('/tickets/'+card.id+'/context')).json().data;card=(await f.write('POST','/tickets/'+card.id+'/claim',{session_id:session.id,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id},card.etag)).json().data;context=(await f.read('/tickets/'+card.id+'/context')).json().data;const body={ticket_id:card.id,decision_id:null,text:'User question',mode:'start',expected_thread_id:session.thread_id,expected_turn_id:null,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id};const stale=await f.write('POST','/sessions/'+session.id+'/send',{...body,expected_assignment_epoch:0},session.etag);assert.equal(stale.statusCode,409,stale.body);assert.equal(f.calls.length,1);f.setScopeBlocked(true);const blocked=await f.write('POST','/sessions/'+session.id+'/send',body,session.etag);assert.equal(blocked.json().error.code,'DIRECTORY_SCOPE_UNVERIFIED',blocked.body);assert.equal(f.calls.length,1);f.setScopeBlocked(false);const sent=await f.write('POST','/sessions/'+session.id+'/send',body,session.etag);assert.equal(sent.statusCode,201,sent.body);assert.equal(sent.json().data.status,'accepted');assert.equal((await f.read('/tickets/'+card.id)).json().data.state,'todo');assert.equal(f.calls.at(-1).method,'turn/start');assert.ok(f.calls.at(-1).params.input[0].text.includes('Current requirements'));const wire={connectionId:f.transport.connectionId,id:0,method:'item/commandExecution/requestApproval',params:{threadId:session.thread_id,turnId:'test-turn',itemId:'approval-item',command:'Write-Output harmless',cwd:f.workspaceRoot,environmentId:'local',proposedExecpolicyAmendment:['Write-Output','harmless'],availableDecisions:['accept',{acceptWithExecpolicyAmendment:{execpolicy_amendment:['Write-Output','harmless']}},'decline']}};f.hooks.onRequest(wire);const pending=(await f.read('/sessions/'+session.id+'/requests')).json().data[0];assert.ok(pending);const answer={provider_request_id:'0',expected_thread_id:session.thread_id,expected_turn_id:'test-turn',decision:'approve_once',answers:[]};const wrong=await f.write('POST','/sessions/'+session.id+'/requests/'+pending.id+'/reply',{...answer,expected_turn_id:'wrong'},pending.etag);assert.equal(wrong.statusCode,409,wrong.body);assert.equal(f.replies.length,0);const invalid=await f.write('POST','/sessions/'+session.id+'/requests/'+pending.id+'/reply',{...answer,decision:'answer',answers:[{question_id:'wrong',value:'value'}]},pending.etag);assert.equal(invalid.json().error.code,'INVALID_PROVIDER_REPLY',invalid.body);assert.equal((await f.read('/sessions/'+session.id+'/requests')).json().data.length,1);const reply=await f.write('POST','/sessions/'+session.id+'/requests/'+pending.id+'/reply',answer,pending.etag);assert.equal(reply.statusCode,200,reply.body);assert.equal(f.replies.length,1);assert.deepEqual(f.replies[0].result,{decision:'accept'});const audit=(await f.read('/sessions/'+session.id+'/reply-history?limit=20')).json().data[0];assert.equal(audit.local_write_recorded,true);assert.ok(audit.operation_display.includes('Write-Output harmless'));assert.equal(audit.provider_request_id,'0');const again=await f.write('POST','/sessions/'+session.id+'/requests/'+pending.id+'/reply',answer,pending.etag);assert.equal(again.statusCode,409,again.body);assert.equal(f.replies.length,1);f.hooks.onNotification({method:'turn/completed',params:{threadId:session.thread_id,turn:{id:'test-turn',status:'completed',items:[]}}});assert.equal((await f.read('/tickets/'+card.id)).json().data.state,'todo');});

test('explicit empty-thread replacement preserves the previous binding and refuses any session with a sent prompt',async t=>{const f=await fixture(t),grant=(await f.write('POST','/local/directories/pick',{purpose:'project',access:'read'})).json().data,first=(await f.write('PATCH','/sessions/'+f.s.id+'/binding',{thread_id:null,directory_grant_id:grant.id,mode:'managed',single_writer_confirmed:true},f.s.etag)).json().data;const payload={thread_id:null,directory_grant_id:grant.id,mode:'managed',single_writer_confirmed:true,recover_empty:true,previous_thread_id:first.thread_id};const recovered=await f.write('PATCH','/sessions/'+f.s.id+'/binding',payload,first.etag);assert.equal(recovered.statusCode,200,recovered.body);assert.equal(f.store.db.prepare('SELECT count(*) n FROM managed_bindings WHERE session_id=?').get(f.s.id)!.n,2);const current=recovered.json().data;f.store.db.prepare("INSERT INTO provider_effects VALUES (?,?,?,?,?,?,?,?)").run('sent',f.s.id,'send','unknown','scope','key','hash',JSON.stringify({status:'unknown'}));const denied=await f.write('PATCH','/sessions/'+f.s.id+'/binding',{...payload,previous_thread_id:current.thread_id},current.etag);assert.equal(denied.statusCode,409,denied.body);assert.equal(denied.json().error.code,'EMPTY_THREAD_RECOVERY_DENIED');assert.equal(f.calls.length,2);});

test('native directory proof cannot be replaced by caller writer confirmation and never creates a provider thread when missing',async t=>{const f=await fixture(t);f.setScopeBlocked(true);const g=(await f.write('POST','/local/directories/pick',{purpose:'project',access:'read'})).json().data;const r=await f.write('PATCH','/sessions/'+f.s.id+'/binding',{thread_id:null,directory_grant_id:g.id,mode:'managed',single_writer_confirmed:true},f.s.etag);assert.equal(r.statusCode,409,r.body);assert.equal(r.json().error.code,'WINDOWS_SANDBOX_SETUP_REQUIRED');assert.equal(f.calls.length,0);assert.equal(f.store.db.prepare('SELECT count(*) n FROM managed_threads').get()!.n,0);});

test('failed provider reply remains readable after reopening and cannot dispatch twice',async t=>{const f=await fixture(t,true),grant=(await f.write('POST','/local/directories/pick',{purpose:'project',access:'read_write'})).json().data;let session=(await f.write('PATCH','/sessions/'+f.s.id+'/binding',{thread_id:null,directory_grant_id:grant.id,mode:'managed',single_writer_confirmed:true},f.s.etag)).json().data;let instruction=(await f.read('/projects/'+f.p.id+'/instruction')).json().data;instruction=(await f.write('PATCH','/projects/'+f.p.id+'/instruction',{body:'Current requirements'},instruction.etag)).json().data;await f.write('POST','/projects/'+f.p.id+'/instruction/publish',{change_note:'v1'},instruction.etag);let card=(await f.write('POST','/projects/'+f.p.id+'/tickets',{title:'Discuss owned task',type:'general',definition:{description:'Discuss only',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})).json().data;card=(await f.write('POST','/tickets/'+card.id+'/transition',{action:'prepare'},card.etag)).json().data;let context=(await f.read('/tickets/'+card.id+'/context')).json().data;card=(await f.write('POST','/tickets/'+card.id+'/claim',{session_id:session.id,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id},card.etag)).json().data;context=(await f.read('/tickets/'+card.id+'/context')).json().data;const body={ticket_id:card.id,decision_id:null,text:'User question',mode:'start',expected_thread_id:session.thread_id,expected_turn_id:null,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id};const stale=await f.write('POST','/sessions/'+session.id+'/send',{...body,expected_assignment_epoch:0},session.etag);assert.equal(stale.statusCode,409,stale.body);assert.equal(f.calls.length,1);f.setScopeBlocked(true);const blocked=await f.write('POST','/sessions/'+session.id+'/send',body,session.etag);assert.equal(blocked.json().error.code,'DIRECTORY_SCOPE_UNVERIFIED',blocked.body);assert.equal(f.calls.length,1);f.setScopeBlocked(false);const sent=await f.write('POST','/sessions/'+session.id+'/send',body,session.etag);assert.equal(sent.statusCode,201,sent.body);assert.equal(sent.json().data.status,'accepted');assert.equal((await f.read('/tickets/'+card.id)).json().data.state,'todo');assert.equal(f.calls.at(-1).method,'turn/start');assert.ok(f.calls.at(-1).params.input[0].text.includes('Current requirements'));
const wire={connectionId:f.transport.connectionId,id:7,method:'item/commandExecution/requestApproval',params:{threadId:session.thread_id,turnId:'test-turn',itemId:'failed-approval',command:'Write-Output harmless',cwd:f.workspaceRoot,availableDecisions:['accept','decline']}};
f.hooks.onRequest(wire);
const pending=(await f.read('/sessions/'+session.id+'/requests')).json().data[0];
let attempts=0;
f.transport.reply=()=>{attempts++;throw Error('PROVIDER_DISCONNECTED');};
const bodyReply={provider_request_id:'7',expected_thread_id:session.thread_id,expected_turn_id:'test-turn',decision:'approve_once',answers:[]},key=randomUUID(),path='/sessions/'+session.id+'/requests/'+pending.id+'/reply';
const failed=await f.write('POST',path,bodyReply,pending.etag,key);
assert.equal(failed.json().error.code,'DELIVERY_UNKNOWN',failed.body);
assert.equal((await f.read('/sessions/'+session.id+'/requests')).json().data.length,0);
const history=await f.read('/sessions/'+session.id+'/reply-history?limit=100');
assert.equal(history.statusCode,200,history.body);
assert.equal(history.json().data[0].decision,'approve_once');
assert.equal(history.json().data[0].status,'unknown');
await f.write('POST',path,bodyReply,pending.etag,key);
await f.write('POST',path,bodyReply,pending.etag);
assert.equal(attempts,1);
await f.app.close();
f.store.close();
f.store.close=()=>{};
const reopened=await localFixture(t,Date.now,undefined,{store:openStore(resolve(f.workspaceRoot,'board.sqlite'))});
try{
const recovered=await reopened.read('/sessions/'+session.id+'/reply-history?limit=100');
assert.equal(recovered.statusCode,200,recovered.body);
assert.equal(recovered.json().data[0].decision,'approve_once');
assert.equal(recovered.json().data[0].provider_request_id,'7');
assert.equal(recovered.json().data[0].status,'unknown');
await reopened.write('POST',path,bodyReply,pending.etag,key);
await reopened.write('POST',path,bodyReply,pending.etag);
assert.equal(attempts,1);
}finally{
await reopened.app.close();
reopened.store.close();
reopened.store.close=()=>{};
}
});
test('failed user answer retains original values after reopening and cannot dispatch twice',async t=>{const f=await fixture(t,true),grant=(await f.write('POST','/local/directories/pick',{purpose:'project',access:'read_write'})).json().data;let session=(await f.write('PATCH','/sessions/'+f.s.id+'/binding',{thread_id:null,directory_grant_id:grant.id,mode:'managed',single_writer_confirmed:true},f.s.etag)).json().data;let instruction=(await f.read('/projects/'+f.p.id+'/instruction')).json().data;instruction=(await f.write('PATCH','/projects/'+f.p.id+'/instruction',{body:'Current requirements'},instruction.etag)).json().data;await f.write('POST','/projects/'+f.p.id+'/instruction/publish',{change_note:'v1'},instruction.etag);let card=(await f.write('POST','/projects/'+f.p.id+'/tickets',{title:'Discuss owned task',type:'general',definition:{description:'Discuss only',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})).json().data;card=(await f.write('POST','/tickets/'+card.id+'/transition',{action:'prepare'},card.etag)).json().data;let context=(await f.read('/tickets/'+card.id+'/context')).json().data;card=(await f.write('POST','/tickets/'+card.id+'/claim',{session_id:session.id,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id},card.etag)).json().data;context=(await f.read('/tickets/'+card.id+'/context')).json().data;const body={ticket_id:card.id,decision_id:null,text:'User question',mode:'start',expected_thread_id:session.thread_id,expected_turn_id:null,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id};const stale=await f.write('POST','/sessions/'+session.id+'/send',{...body,expected_assignment_epoch:0},session.etag);assert.equal(stale.statusCode,409,stale.body);assert.equal(f.calls.length,1);f.setScopeBlocked(true);const blocked=await f.write('POST','/sessions/'+session.id+'/send',body,session.etag);assert.equal(blocked.json().error.code,'DIRECTORY_SCOPE_UNVERIFIED',blocked.body);assert.equal(f.calls.length,1);f.setScopeBlocked(false);const sent=await f.write('POST','/sessions/'+session.id+'/send',body,session.etag);assert.equal(sent.statusCode,201,sent.body);assert.equal(sent.json().data.status,'accepted');assert.equal((await f.read('/tickets/'+card.id)).json().data.state,'todo');assert.equal(f.calls.at(-1).method,'turn/start');assert.ok(f.calls.at(-1).params.input[0].text.includes('Current requirements'));
const wire={connectionId:f.transport.connectionId,id:7,method:'item/tool/requestUserInput',params:{threadId:session.thread_id,turnId:'test-turn',itemId:'failed-approval',questions:[{id:'choice',question:'Which option?',options:[{label:'Keep'}]}]}};
f.hooks.onRequest(wire);
const pending=(await f.read('/sessions/'+session.id+'/requests')).json().data[0];
let attempts=0;
f.transport.reply=()=>{attempts++;throw Error('PROVIDER_DISCONNECTED');};
const bodyReply={provider_request_id:'7',expected_thread_id:session.thread_id,expected_turn_id:'test-turn',decision:'answer',answers:[{question_id:'choice',value:'Keep original <text>'}]},key=randomUUID(),path='/sessions/'+session.id+'/requests/'+pending.id+'/reply';
const failed=await f.write('POST',path,bodyReply,pending.etag,key);
assert.equal(failed.json().error.code,'DELIVERY_UNKNOWN',failed.body);
assert.equal((await f.read('/sessions/'+session.id+'/requests')).json().data.length,0);
const history=await f.read('/sessions/'+session.id+'/reply-history?limit=100');
assert.equal(history.statusCode,200,history.body);
assert.equal(history.json().data[0].decision,'answer');
assert.equal(history.json().data[0].status,'unknown');
await f.write('POST',path,bodyReply,pending.etag,key);
await f.write('POST',path,bodyReply,pending.etag);
assert.equal(attempts,1);
await f.app.close();
f.store.close();
f.store.close=()=>{};
const reopened=await localFixture(t,Date.now,undefined,{store:openStore(resolve(f.workspaceRoot,'board.sqlite'))});
try{
const recovered=await reopened.read('/sessions/'+session.id+'/reply-history?limit=100');
assert.equal(recovered.statusCode,200,recovered.body);
assert.equal(recovered.json().data[0].decision,'answer');
assert.equal(recovered.json().data[0].provider_request_id,'7');
assert.equal(recovered.json().data[0].status,'unknown');
assert.deepEqual(recovered.json().data[0].answers,[{question_id:'choice',value:'Keep original <text>'}]);
assert.equal(recovered.json().data[0].questions[0].prompt,'Which option?');
assert.equal(recovered.json().data[0].local_write_recorded,false);
await reopened.write('POST',path,bodyReply,pending.etag,key);
await reopened.write('POST',path,bodyReply,pending.etag);
assert.equal(attempts,1);
}finally{
await reopened.app.close();
reopened.store.close();
reopened.store.close=()=>{};
}
});

test('native product metadata reports implemented conversation capabilities without connecting a provider',async t=>{
 const f=await fixture(t);const response=await f.read('/local/app');
 assert.equal(response.statusCode,200,response.body);
 for(const capability of ['embedded_chat','start_turn','steer_turn','provider_approval','native_directory_picker'])assert.equal(response.json().data.capabilities[capability],true,capability);
 assert.equal(f.calls.length,0);
 const preference=await f.write('PATCH','/local/preferences',{locale:'en'},response.json().data.etag);
 assert.equal(preference.statusCode,200,preference.body);
 assert.deepEqual(preference.json().data.capabilities,response.json().data.capabilities);
});
