import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {localFixture} from '../../apps/api/test/local-fixture.ts';
const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC-1',text:'Proof',required:true},{id:'AC-optional',text:'Optional verification',required:false}],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
async function setup(t:Parameters<typeof localFixture>[0]){const f=await localFixture(t),p=(await f.write('POST','/projects',{name:'Accepted work',key:'DONE',default_ticket_type:'general'})).json().data,base='/projects/'+p.id;let i=(await f.read(base+'/instruction')).json().data;i=(await f.write('PATCH',base+'/instruction',{body:'Current rules'},i.etag)).json().data;await f.write('POST',base+'/instruction/publish',{change_note:'v1'},i.etag);
 async function card(title:string,extra:object={}){let c=(await f.write('POST',base+'/tickets',{title,type:'general',definition,completion_gate:'work_completed',priority:'P2',...extra})).json().data;const r=await f.write('POST','/tickets/'+c.id+'/transition',{action:'prepare'},c.etag);assert.equal(r.statusCode,200,r.body);return r.json().data;}
 async function start(c:any,reportExtra:object={}){c=(await f.write('PATCH','/tickets/'+c.id,{assignee:{kind:'owner',id:f.store.identity.owner_id},session_id:null},c.etag)).json().data;const snapshot=(await f.read('/tickets/'+c.id+'/context')).json().data;const report={host_label:'host',workspace_label:c.id,workspace_mode:c.type==='code'?'filesystem':'logical',checks_summary:'Explicit check',...reportExtra};const r=await f.write('POST','/tickets/'+c.id+'/start',{snapshot_id:snapshot.snapshot_id,expected_assignment_epoch:c.assignment_epoch,workspace_report:report},c.etag);assert.equal(r.statusCode,201,r.body);return r.json().data;}
 function input(started:any){return {expected_assignment_epoch:started.ticket.assignment_epoch,snapshot_id:started.execution.acked_snapshot_id,summary:'已完成并保留依据',acceptance_results:[{id:'AC-1',status:'pass',evidence:'Manual acceptance evidence'},{id:'AC-optional',status:'not_run',evidence:'Optional environment unavailable'}],result:{body:'可独立验收的完整正文结果',artifact_refs:[],tests:[],unverified:['未部署'],handoff_summary:'可复核当前结果'}};}
 return {...f,p,base,card,start,input};}

test('audit reproduction: explicit ancestor acceptance uses effective leaves and never silently closes an intermediate parent',async t=>{
 const f=await setup(t),a=await f.card('A'),b=await f.card('B',{parent_ticket_id:a.id}),c=await f.start(await f.card('C',{parent_ticket_id:b.id}));
 assert.equal((await f.read('/tickets/'+a.id+'/closure-preview')).json().data.eligible,false);
 const complete=await f.write('POST','/executions/'+c.execution.id+'/complete',f.input(c),c.ticket.etag);assert.equal(complete.statusCode,200,complete.body);
 const preview=(await f.read('/tickets/'+a.id+'/closure-preview')).json().data;assert.equal(preview.eligible,true);assert.equal(preview.effective_leaves,1);
 const current=(await f.read('/tickets/'+a.id)).json().data,snapshot=(await f.read('/tickets/'+a.id+'/context')).json().data;
 const closure=await f.write('POST','/tickets/'+a.id+'/closure',{snapshot_id:snapshot.snapshot_id,expected_descendant_signature:preview.descendant_signature,summary:'Explicit owner acceptance of A',acceptance_results:f.input(c).acceptance_results,session_id:null},current.etag);assert.equal(closure.statusCode,201,closure.body);
 assert.equal((await f.read('/tickets/'+a.id)).json().data.state,'done');assert.equal((await f.read('/tickets/'+b.id)).json().data.state,'todo');
 await f.write('POST','/tickets/'+c.ticket.id+'/transition',{action:'reopen',reason:'Recheck leaf'},complete.json().data.ticket.etag);
 assert.equal((await f.read('/tickets/'+a.id)).json().data.state,'todo');assert.equal((await f.read('/tickets/'+a.id)).json().data.closure_valid,false);
});
