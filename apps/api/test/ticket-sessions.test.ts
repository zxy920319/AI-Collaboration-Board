import assert from 'node:assert/strict';
import {test} from 'node:test';
import {participantFixture} from './participant-fixture.ts';

test('many-to-many sessions retain separate concurrent executions and exact write authority',async t=>{
 const f=await participantFixture(t),a=await f.card('A'),b=await f.card('B');
 const first=await f.start(0,a.id),second=await f.start(1,a.id),third=await f.start(0,b.id,'work-b');
 assert.notEqual(first.execution.id,second.execution.id);
 const list=await f.read(0,'/tickets/'+a.id+'/sessions');assert.equal(list.statusCode,200,list.body);assert.deepEqual(new Set(list.json().data.map((s:any)=>s.id)),new Set(f.sessions.map(s=>s.id)));
 assert.equal((await f.read(0,'/tickets/'+b.id+'/sessions')).json().data[0].id,f.sessions[0].id);
 assert.equal((await f.post(1,'/executions/'+first.execution.id+'/progress',{expected_assignment_epoch:first.ticket.assignment_epoch,summary:'Wrong session'})).statusCode,403);
 for(const [i,e]of [[0,first],[1,second],[0,third]] as const){const r=await f.post(i,'/executions/'+e.execution.id+'/progress',{expected_assignment_epoch:e.ticket.assignment_epoch,summary:'Session-specific progress'});assert.equal(r.statusCode,201,r.body);}
 let c=(await f.read(0,'/tickets/'+a.id)).json().data;
 const stopped=await f.post(0,'/executions/'+first.execution.id+'/stop',{reason:'This participant is stopping',clear_assignee:true},c.etag);assert.equal(stopped.statusCode,200,stopped.body);
 c=(await f.read(1,'/tickets/'+a.id)).json().data;assert.equal(c.state,'in_progress');
 const progress=await f.post(1,'/executions/'+second.execution.id+'/progress',{expected_assignment_epoch:second.ticket.assignment_epoch,summary:'Other participant still active'});assert.equal(progress.statusCode,201,progress.body);
 assert.equal(f.store.db.prepare("SELECT count(*) n FROM executions WHERE ticket_id=? AND state='active'").get(a.id)!.n,1);
});

test('multiple participants cannot write the same occupied physical workspace',async t=>{
 const f=await participantFixture(t),a=await f.card();await f.start(0,a.id,'shared');
 const c=(await f.read(1,'/tickets/'+a.id)).json().data,snapshot=(await f.read(1,'/tickets/'+a.id+'/context')).json().data;
 const claim=await f.post(1,'/tickets/'+a.id+'/claim',{session_id:f.sessions[1].id,expected_assignment_epoch:c.assignment_epoch,snapshot_id:snapshot.snapshot_id},c.etag);assert.equal(claim.statusCode,201,claim.body);
 const current=claim.json().data,ctx=(await f.read(1,'/tickets/'+a.id+'/context')).json().data;
 const response=await f.post(1,'/tickets/'+a.id+'/start',{expected_assignment_epoch:current.assignment_epoch,snapshot_id:ctx.snapshot_id,workspace_report:{host_label:'host',workspace_label:'shared',workspace_mode:'filesystem',checks_summary:'Checked'}},current.etag);
 assert.equal(response.statusCode,409,response.body);assert.equal(response.json().error.code,'WORKSPACE_BUSY');
});

test('each linked participant can report its ticket PR without exclusive ownership',async t=>{
 const f=await participantFixture(t),c=await f.card();await f.start(0,c.id);await f.start(1,c.id);
 const current=(await f.read(1,'/tickets/'+c.id)).json().data;
 const result=await f.post(1,'/tickets/'+c.id+'/pull-request',{expected_latest_id:null,url:'https://github.com/example/repo/pull/1',state:'draft',summary:'Second participant result',tests:[],remaining:[]},current.etag);
 assert.equal(result.statusCode,201,result.body);
});

test('participants block and resume only their own execution while ticket shows unresolved blockers',async t=>{
 const f=await participantFixture(t),c=await f.card(),a=await f.start(0,c.id),b=await f.start(1,c.id);
 const current=async()=>(await f.ownerRead('/tickets/'+c.id)).json().data;
 let card=await current();let r=await f.post(0,'/executions/'+a.execution.id+'/block',{expected_assignment_epoch:card.assignment_epoch,reason:'A needs information',unblock_condition:'A receives information',next_step:'A waits'},card.etag);assert.equal(r.statusCode,200,r.body);
 card=await current();let ctx=(await f.read(1,'/tickets/'+c.id+'/context')).json().data;r=await f.post(1,'/executions/'+b.execution.id+'/resume',{expected_assignment_epoch:card.assignment_epoch,snapshot_id:ctx.snapshot_id},card.etag);assert.equal(r.statusCode,409,'B must not clear A blockage');
 r=await f.post(1,'/executions/'+b.execution.id+'/block',{expected_assignment_epoch:card.assignment_epoch,reason:'B needs a decision',unblock_condition:'B receives decision',next_step:'B waits'},card.etag);assert.equal(r.statusCode,200,r.body);
 card=await current();ctx=(await f.read(0,'/tickets/'+c.id+'/context')).json().data;r=await f.post(0,'/executions/'+a.execution.id+'/resume',{expected_assignment_epoch:card.assignment_epoch,snapshot_id:ctx.snapshot_id},card.etag);assert.equal(r.statusCode,200,r.body);assert.equal(r.json().data.ticket.state,'blocked');assert.match(r.json().data.ticket.attention.summary,/B needs/);
 card=await current();ctx=(await f.read(1,'/tickets/'+c.id+'/context')).json().data;r=await f.post(1,'/executions/'+b.execution.id+'/resume',{expected_assignment_epoch:card.assignment_epoch,snapshot_id:ctx.snapshot_id},card.etag);assert.equal(r.statusCode,200,r.body);assert.equal(r.json().data.ticket.state,'in_progress');
});
