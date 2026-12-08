import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localFixture} from './local-fixture.ts';

test('task searches share normalized title body and key matching while retaining attention scope',async t=>{
 const f=await localFixture(t);
 const project=(await f.write('POST','/projects',{name:'Search',key:'SEARCH',default_ticket_type:'general'})).json().data;
 const base='/projects/'+project.id;
 let instruction=(await f.read(base+'/instruction')).json().data;
 instruction=(await f.write('PATCH',base+'/instruction',{body:'Search rules'},instruction.etag)).json().data;
 await f.write('POST',base+'/instruction/publish',{change_note:'v1'},instruction.etag);
 const made=await f.write('POST',base+'/tickets',{title:'ＡＢＣ任务',type:'general',definition:{description:'Only body Needle正文',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'});
 assert.equal(made.statusCode,201,made.body);
 const card=made.json().data;
 // A saved owner decision makes this exact ticket eligible for attention.
 const saved=await f.write('POST','/tickets/'+card.id+'/decisions',{body:'Needs handback',expected_assignment_epoch:card.assignment_epoch,session_id:null},card.etag);
 assert.equal(saved.statusCode,201,saved.body);
 for(const q of [' abc ',' needle正文 ',card.key.toLowerCase(),'   ','missing']){
  const expected=q==='missing'?[]:[card.id];
  for(const entry of ['/tickets','/ticket-index','/attention']){
   const result=await f.read(base+entry+'?q='+encodeURIComponent(q));
   assert.equal(result.statusCode,200,result.body);
   assert.deepEqual(result.json().data.map((v:any)=>v.id),expected,entry+' '+q);
  }
 }
});
