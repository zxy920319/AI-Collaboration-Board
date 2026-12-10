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

test('related rows show per-ticket execution state and count block, resume, stop and attributable assessment activity',async t=>{
 const f=await participantFixture(t),c=await f.card(),other=await f.card('Other ticket'),a=await f.start(0,c.id),b=await f.start(1,c.id);await f.start(0,other.id,'other-directory');
 const list=async()=>{const r=await f.read(0,'/tickets/'+c.id+'/sessions');assert.equal(r.statusCode,200,r.body);return r.json().data;};
 let card=(await f.ownerRead('/tickets/'+c.id)).json().data;
 const blocked=await f.post(0,'/executions/'+a.execution.id+'/block',{expected_assignment_epoch:card.assignment_epoch,reason:'Needs a decision',unblock_condition:'Decision arrives',next_step:'Wait'},card.etag);assert.equal(blocked.statusCode,200,blocked.body);
 let rows=await list();assert.equal(rows[0].id,f.sessions[0].id);assert.equal(rows[0].ticket_execution_state,'blocked');assert.ok(rows[0].ticket_activity_at>=blocked.json().data.execution.blockage.blocked_at);
 card=(await f.ownerRead('/tickets/'+c.id)).json().data;
 const stopped=await f.post(1,'/executions/'+b.execution.id+'/stop',{reason:'Participant finished its contribution',clear_assignee:true},card.etag);assert.equal(stopped.statusCode,200,stopped.body);
 rows=await list();assert.equal(rows[0].id,f.sessions[1].id);assert.equal(rows[0].ticket_execution_state,'stopped');assert.ok(rows[0].ticket_activity_at>=stopped.json().data.execution.ended_at);
 const at='2099-01-01T00:00:00.000Z';f.store.db.prepare('INSERT INTO hierarchy_events(project_id,object_id,action,actor_id,created_at,payload) VALUES(?,?,?,?,?,?)').run(f.project.id,c.id,'assessment.reported',f.agent.id,at,JSON.stringify({session_id:f.sessions[0].id}));
 f.store.db.prepare('INSERT INTO hierarchy_events(project_id,object_id,action,actor_id,created_at,payload) VALUES(?,?,?,?,?,?)').run(f.project.id,other.id,'assessment.reported',f.agent.id,'2100-01-01T00:00:00.000Z',JSON.stringify({session_id:f.sessions[1].id}));
 rows=await list();assert.equal(rows[0].id,f.sessions[0].id);assert.equal(rows[0].ticket_activity_at,at);assert.equal(rows[0].ticket_execution_state,'blocked');
 card=(await f.ownerRead('/tickets/'+c.id)).json().data;const ctx=(await f.read(0,'/tickets/'+c.id+'/context')).json().data;const resumed=await f.post(0,'/executions/'+a.execution.id+'/resume',{expected_assignment_epoch:card.assignment_epoch,snapshot_id:ctx.snapshot_id},card.etag);assert.equal(resumed.statusCode,200,resumed.body);assert.equal((await list())[0].ticket_execution_state,'active');
});


test('linked session without an execution has unknown participation',async t=>{
 const f=await participantFixture(t),c=await f.card();const r=await f.post(0,'/tickets/'+c.id+'/sessions',{session_id:f.sessions[0].id});assert.equal(r.statusCode,201,r.body);
 const row=(await f.read(0,'/tickets/'+c.id+'/sessions')).json().data[0];assert.equal(row.ticket_execution_state,'unknown');const event=f.store.db.prepare("SELECT max(created_at) at FROM hierarchy_events WHERE object_id=? AND action='ticket.session_linked' AND json_extract(payload,'$.target_session_id')=?").get(c.id,f.sessions[0].id)!;assert.equal(row.ticket_activity_at,[row.linked_at,String(event.at)].sort().at(-1));
});
