import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {localFixture} from './local-fixture.ts';

test('new projects receive independent workflow drafts and task context defaults before publication',async t=>{
 const f=await localFixture(t);
 const create=async(key:string)=>(await f.write('POST','/projects',{name:key,key,default_ticket_type:'general'})).json().data;
 const first=await create('FIRST'),firstPath=`/projects/${first.id}/instruction`;
 const initial=(await f.read(firstPath)).json().data;
 assert.ok(initial.default_body.trim());assert.equal(initial.draft_body,initial.default_body);assert.equal(initial.published,null);
 const edited=(await f.write('PATCH',firstPath,{body:'Only this project'},initial.etag)).json().data;
 await f.write('POST',firstPath+'/publish',{change_note:'Project-specific requirements'},edited.etag);
 const second=await create('SECOND'),other=(await f.read(`/projects/${second.id}/instruction`)).json().data;
 assert.equal(other.draft_body,initial.default_body);assert.equal(other.published,null);
 const ticket=(await f.write('POST',`/projects/${second.id}/tickets`,{title:'First task',type:'general',definition:{description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})).json().data;
 const context=(await f.read(`/tickets/${ticket.id}/context`)).json().data.content;
 assert.equal(context.default_instruction.body,initial.default_body);
 assert.equal(context.default_instruction.sha256,createHash('sha256').update(initial.default_body).digest('hex'));
 assert.equal(context.instruction.revision,0);
 assert.equal((await f.read(firstPath)).json().data.published.body,'Only this project');
});
