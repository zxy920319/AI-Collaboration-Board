import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
const scenario = JSON.parse(readFileSync(new URL('../../../api/compat/retrospective.json', import.meta.url), 'utf8'));
const definition={description:'Useful verified improvement',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
async function fixture(t:any){
 const f=await localFixture(t),p=(await f.write('POST','/projects',{name:'Ordinary improvements',key:'ACTION',default_ticket_type:'general'})).json().data,base='/projects/'+p.id;
 let i=(await f.read(base+'/instruction')).json().data;i=(await f.write('PATCH',base+'/instruction',{body:'Current requirements'},i.etag)).json().data;await f.write('POST',base+'/instruction/publish',{change_note:'v1'},i.etag);
 const task=(await f.write('POST',base+'/tickets',{title:'Original work',type:'general',definition,completion_gate:'work_completed',priority:'P2'})).json().data;
 let retro=(await f.write('POST',base+'/retrospectives',{scope:'ticket',ticket_id:task.id,title:scenario.title,body:scenario.body,source_ids:[task.id],user_instruction:scenario.instruction})).json().data;
 retro=(await f.write('PATCH','/retrospectives/'+retro.id,{state:'recorded',receipt:'Useful improvement identified'},retro.etag)).json().data;
 const proposed=await f.write('POST',base+'/knowledge-candidates',{retro_id:retro.id,retro_revision:retro.revision,proposal_key:scenario.proposalKey,title:'Improve exact case',body:'Implement a narrow correction',future_use:'Avoid the same concrete repeated failure',applicability:{module:'Local API',change_type:'Bug fix',version:'Current'},evidence:['Actual original work and review'],assumptions:[],suggested_classification:'improvement',change_type:'add',replaces:[]});assert.equal(proposed.statusCode,201,proposed.body);
 let candidate=proposed.json().data;
 assert.equal(retro.sources[0].id,task.id);
 assert.equal(candidate.source.retro_id,retro.id);
 assert.equal(candidate.source.revision,retro.revision);
 assert.equal(candidate.state,scenario.steps[0]);
 const review=await f.write('POST','/knowledge-candidates/'+candidate.id+'/review',{decision:'approve',classification:'improvement',target:null,receipt:'Owner confirms this is a useful action proposal'},candidate.etag);assert.equal(review.statusCode,200,review.body);candidate=review.json().data;
 assert.equal(candidate.state,scenario.steps[1]);
 assert.equal(candidate.approval.classification,scenario.classification);
 const path='/retrospectives/'+retro.id+'/actions',input={candidate_id:candidate.id,action_key:scenario.actionKey,parent_ticket_id:task.id,node_id:null,title:scenario.actionTitle,type:'general',definition,completion_gate:'work_completed',priority:'P2'};
 async function start(id:string){let c=(await f.read('/tickets/'+id)).json().data;if(c.state==='backlog')c=(await f.write('POST','/tickets/'+id+'/transition',{action:'prepare'},c.etag)).json().data;c=(await f.write('PATCH','/tickets/'+id,{assignee:{kind:'owner',id:f.store.identity.owner_id},session_id:null},c.etag)).json().data;
  const context=(await f.read('/tickets/'+id+'/context')).json().data;const r=await f.write('POST','/tickets/'+id+'/start',{snapshot_id:context.snapshot_id,expected_assignment_epoch:c.assignment_epoch,workspace_report:{host_label:'host',workspace_label:id,workspace_mode:'logical',checks_summary:'Explicit owner test'}},c.etag);assert.equal(r.statusCode,201,r.body);return r.json().data;}
 return {...f,p,base,task,retro,candidate,path,input,start};
}
test('confirmed improvement creates one ordinary backlog ticket and a separate immutable link even for new-key retries',async t=>{
 const f=await fixture(t),before=(await f.read('/retrospectives/'+f.retro.id)).json().data,key=randomUUID();
 const created=await f.write('POST',f.path,f.input,f.candidate.etag,key);assert.equal(created.statusCode,201,created.body);const ticket=created.json().data;
 assert.equal(ticket.state,'todo');assert.equal(ticket.parent_ticket_id,f.task.id);assert.equal(ticket.assignee,null);assert.equal(ticket.session_id,null);
 assert.equal((await f.write('POST',f.path,f.input,f.candidate.etag,key)).json().data.id,ticket.id);
 const logical=await f.write('POST',f.path,f.input,f.candidate.etag);assert.equal(logical.statusCode,201,logical.body);assert.equal(logical.json().data.id,ticket.id);
 const changed=await f.write('POST',f.path,{...f.input,title:'Silently changed scope'},f.candidate.etag);assert.equal(changed.statusCode,409,changed.body);
 const after=(await f.read('/retrospectives/'+f.retro.id)).json().data;assert.equal(after.body,before.body);assert.equal(after.revision,before.revision);assert.equal(after.state,'recorded');assert.deepEqual(after.action_ticket_ids,[ticket.id]);assert.notEqual(after.etag,before.etag);
 const indexed=(await f.read(f.base+'/retrospectives')).json().data.find((item:any)=>item.id===f.retro.id);assert.equal(indexed.etag,after.etag);
 assert.equal((await f.app.inject({url:'/api/v1/retrospectives/'+f.retro.id,headers:{...f.headers,'if-none-match':before.etag}})).statusCode,200);
 assert.equal((await f.app.inject({url:'/api/v1/retrospectives/'+f.retro.id,headers:{...f.headers,'if-none-match':after.etag}})).statusCode,304);
 assert.equal((await f.read('/retrospectives/'+f.retro.id+'/revisions')).json().data.length,2,'adding an action link does not rewrite a closed report revision');
 const candidate=(await f.read('/knowledge-candidates/'+f.candidate.id)).json().data;assert.equal(candidate.state,'approved');assert.equal(candidate.implementation.status,'ticket_created');
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM tickets').get()!.n,2);assert.equal(f.store.db.prepare('SELECT count(*) n FROM provider_effects').get()!.n,0);assert.equal(f.store.db.prepare('SELECT count(*) n FROM executions').get()!.n,0);
 assert.throws(()=>f.store.db.prepare('DELETE FROM retrospective_action_links WHERE ticket_id=?').run(ticket.id));
});

test('a different logical action key cannot report success without reserving that key for the acknowledged action',async t=>{
 const f=await fixture(t),first=await f.write('POST',f.path,f.input,f.candidate.etag);assert.equal(first.statusCode,201,first.body);
 const substitute=await f.write('POST',f.path,{...f.input,action_key:'unbound-substitute'},f.candidate.etag);
 assert.equal(substitute.statusCode,409,substitute.body);assert.equal(substitute.json().error.code,'ACTION_KEY_CHANGED');
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM retrospective_action_links').get()!.n,1);
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM tickets').get()!.n,2);
});
test('out-of-scope and active work cannot bypass ordinary creation or leave partial links',async t=>{
 const f=await fixture(t),unrelated=(await f.write('POST',f.base+'/tickets',{title:'Outside selected work',type:'general',definition,completion_gate:'work_completed',priority:'P2'})).json().data;
 const outside=await f.write('POST',f.path,{...f.input,parent_ticket_id:unrelated.id},f.candidate.etag);assert.equal(outside.statusCode,422,outside.body);
 assert.equal((await f.write('POST',f.path,f.input,'"stale"')).statusCode,412);
 await f.start(f.task.id);const active=await f.write('POST',f.path,f.input,f.candidate.etag);assert.equal(active.statusCode,409,active.body);assert.equal(active.json().error.code,'ACTIVE_EXECUTION');
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM retrospective_action_links').get()!.n,0);
});

test('planning sessions can create previously approved improvements while unapproved proposals remain blocked',async t=>{
 const f=await fixture(t),agent=(await f.write('POST','/agents',{name:'Proposer'})).json().data;
 const token=(await f.write('POST','/agents/'+agent.id+'/tokens',{project_grants:[{project_id:f.p.id,scopes:['read','plan:write']}]})).json().data;
 const session=(await f.write('POST',f.base+'/sessions',{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
 const credential=(await f.write('POST','/sessions/'+session.id+'/credentials',{token_id:token.id})).json().data;
 const denied=await f.app.inject({method:'POST',url:'/api/v1'+f.path,headers:{...f.headers,authorization:'Bearer '+credential.token_secret,'idempotency-key':randomUUID(),'if-match':f.candidate.etag,'x-planning-reason':encodeURIComponent('User discussion is not owner confirmation')},payload:f.input});assert.equal(denied.statusCode,201,denied.body);
 const proposed=await f.write('POST',f.base+'/knowledge-candidates',{retro_id:f.retro.id,retro_revision:f.retro.revision,proposal_key:'still-unconfirmed',title:'Unconfirmed action',body:'Different proposed work',future_use:'Concrete useful scenario',applicability:{module:'API',change_type:'Fix',version:'Current'},evidence:['Review'],assumptions:[],suggested_classification:'improvement',change_type:'add',replaces:[]});assert.equal(proposed.statusCode,201,proposed.body);
 const c=proposed.json().data,unconfirmed=await f.write('POST',f.path,{...f.input,candidate_id:c.id,action_key:'unconfirmed'},c.etag);assert.equal(unconfirmed.statusCode,409,unconfirmed.body);assert.equal(unconfirmed.json().error.code,'CANDIDATE_NOT_APPROVED');
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM tickets').get()!.n,2);
});

test('confirmed child creation reopens a completed parent under the ordinary hierarchy rules without erasing its accepted history',async t=>{
 const f=await fixture(t),started=await f.start(f.task.id);
 const result=await f.write('POST','/executions/'+started.execution.id+'/complete',{expected_assignment_epoch:started.ticket.assignment_epoch,snapshot_id:started.execution.acked_snapshot_id,summary:'Original work completed',acceptance_results:[{id:'AC',status:'pass',evidence:'Original acceptance'}],result:{body:'Original accepted work',artifact_refs:[],tests:[],unverified:[],handoff_summary:'Completed source work'}},started.ticket.etag);assert.equal(result.statusCode,200,result.body);
 assert.equal((await f.read('/tickets/'+f.task.id)).json().data.state,'done');
 const action=await f.write('POST',f.path,f.input,f.candidate.etag);assert.equal(action.statusCode,201,action.body);
 const parent=(await f.read('/tickets/'+f.task.id)).json().data;assert.equal(parent.state,'todo');assert.equal(parent.closure_valid,false);
 assert.equal((await f.read('/tickets/'+f.task.id+'/completions')).json().data.length,1);
});
test('action creation rolls back a late link failure including ticket number, candidate, closure and activity',async t=>{
 const f=await fixture(t),beforeP=(await f.read(f.base)).json().data,beforeTask=(await f.read('/tickets/'+f.task.id)).json().data;
 const beforeSequence=f.store.db.prepare('SELECT sequence FROM project_activity_state WHERE project_id=?').get(f.p.id)!.sequence;
 f.store.db.exec("CREATE TRIGGER fail_action_link BEFORE INSERT ON retrospective_action_links BEGIN SELECT RAISE(ABORT,'INJECTED_ACTION_LINK_FAILURE'); END;");
 const key=randomUUID(),failed=await f.write('POST',f.path,f.input,f.candidate.etag,key);assert.equal(failed.statusCode,503,failed.body);
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM tickets').get()!.n,1);assert.deepEqual((await f.read('/tickets/'+f.task.id)).json().data,beforeTask);
 assert.deepEqual((await f.read('/knowledge-candidates/'+f.candidate.id)).json().data,f.candidate);assert.equal(f.store.db.prepare('SELECT sequence FROM project_activity_state WHERE project_id=?').get(f.p.id)!.sequence,beforeSequence);
 assert.deepEqual((await f.read(f.base)).json().data,beforeP);f.store.db.exec('DROP TRIGGER fail_action_link');
 const success=await f.write('POST',f.path,f.input,f.candidate.etag,key);assert.equal(success.statusCode,201,success.body);assert.equal(success.json().data.key,'ACTION-002');
});
test('an improvement is implemented only after explicit exact current accepted work proof, never at approval or ticket creation',async t=>{
 const f=await fixture(t),created=await f.write('POST',f.path,f.input,f.candidate.etag);assert.equal(created.statusCode,201,created.body);const task=created.json().data;
 let candidate=(await f.read('/knowledge-candidates/'+f.candidate.id)).json().data;
 assert.equal(candidate.implementation.status,scenario.steps[2]);
 const endpoint='/knowledge-candidates/'+candidate.id+'/implementation';
 const early=await f.write('POST',endpoint,{kind:'completion',ticket_id:task.id,completion_id:randomUUID(),closure_id:null,receipt:'Claim without result'},candidate.etag);assert.equal(early.statusCode,409,early.body);
 const started=await f.start(task.id),complete=await f.write('POST','/executions/'+started.execution.id+'/complete',{expected_assignment_epoch:started.ticket.assignment_epoch,snapshot_id:started.execution.acked_snapshot_id,summary:'Actual improvement completed',acceptance_results:[{id:'AC',status:'pass',evidence:'Verified exact improvement criterion'}],result:{body:'Independently reviewable result',artifact_refs:[],tests:[],unverified:[],handoff_summary:'Use exact accepted result'}},started.ticket.etag);assert.equal(complete.statusCode,200,complete.body);
 const id=complete.json().data.completion_id;
 const observed=await f.read('/knowledge-candidates/'+candidate.id+'/action-result');assert.equal(observed.statusCode,200,observed.body);assert.equal(observed.json().data.id,id);
 const wrong=await f.write('POST',endpoint,{kind:'completion',ticket_id:task.id,completion_id:randomUUID(),closure_id:null,receipt:'Wrong accepted result'},candidate.etag);assert.equal(wrong.statusCode,409,wrong.body);
 const applied=await f.write('POST',endpoint,{kind:'completion',ticket_id:task.id,completion_id:id,closure_id:null,receipt:'Owner checked current accepted improvement result'},candidate.etag);assert.equal(applied.statusCode,200,applied.body);assert.equal(applied.json().data.state,'implemented');assert.equal(applied.json().data.implementation.status,scenario.steps[3]);
});
