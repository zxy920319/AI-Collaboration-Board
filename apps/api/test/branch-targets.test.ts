import assert from 'node:assert/strict';
import {test} from 'node:test';
import {localFixture} from './local-fixture.ts';
const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
test('root guidance is available without publishing custom rules and project instructions remain independent',async t=>{
 const f=await localFixture(t);
 const p=(await f.write('POST','/projects',{name:'One',key:'ONE',default_ticket_type:'general'})).json().data;
 const q=(await f.write('POST','/projects',{name:'Two',key:'TWO',default_ticket_type:'general'})).json().data;
 let one=(await f.read('/projects/'+p.id+'/instruction')).json().data;
 assert.match(one.default_body,/Witchup/);assert.match(one.default_body,/SSOT/);
 one=(await f.write('PATCH','/projects/'+p.id+'/instruction',{body:'Only one'},one.etag)).json().data;
 await f.write('POST','/projects/'+p.id+'/instruction/publish',{change_note:'One'},one.etag);
 assert.equal((await f.read('/projects/'+q.id+'/instruction')).json().data.published,null);
 const c=(await f.write('POST','/projects/'+q.id+'/tickets',{title:'Idea',type:'general',definition,completion_gate:'work_completed',priority:'P2'})).json().data;
 const context=await f.read('/tickets/'+c.id+'/context');assert.equal(context.statusCode,200,context.body);assert.match(context.json().data.content.default_instruction.body,/SSOT/);
});
test('nested work branches select the immediate parent target while the parent integrates upward',async t=>{
 const f=await localFixture(t);let p=(await f.write('POST','/projects',{name:'Branches',key:'BRANCH',default_ticket_type:'code'})).json().data;
 p=(await f.write('PATCH','/projects/'+p.id,{repository:{canonical_url:'https://example.invalid/repo.git',integration_branch:'main'}},p.etag)).json().data;
 const parentResponse=await f.write('POST','/projects/'+p.id+'/tickets',{title:'New logo',type:'code',definition,completion_gate:'merged',priority:'P2',work_branch:'dev.new-logo'});assert.equal(parentResponse.statusCode,201,parentResponse.body);const parent=parentResponse.json().data;
 const child=(await f.write('POST','/projects/'+p.id+'/tickets',{title:'Draw logo',type:'code',definition,completion_gate:'work_completed',priority:'P2',parent_ticket_id:parent.id})).json().data;
 const parentContext=await f.read('/tickets/'+parent.id+'/context');assert.equal(parentContext.statusCode,200,parentContext.body);assert.equal(parentContext.json().data.content.repository.integration_branch,'main');
 const childContext=(await f.read('/tickets/'+child.id+'/context')).json().data;assert.equal(childContext.content.repository.integration_branch,'dev.new-logo');assert.equal(child.completion_gate,'merged');
 const fresh=(await f.read('/tickets/'+parent.id)).json().data;const invalid=await f.write('PATCH','/tickets/'+parent.id,{work_branch:'bad..branch'},fresh.etag);assert.equal(invalid.statusCode,422,invalid.body);
});
