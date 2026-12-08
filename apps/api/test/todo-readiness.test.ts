import {contentHash} from '../src/local/canonical.ts';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {localFixture} from './local-fixture.ts';

const empty={description:'',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
test('a title-only ticket is immediately todo, editable and claimable, with all missing fields checked only at start',async t=>{
 const f=await localFixture(t),p=(await f.write('POST','/projects',{name:'Ideas',key:'IDEAS',default_ticket_type:'general'})).json().data;
 let i=(await f.read('/projects/'+p.id+'/instruction')).json().data;
 i=(await f.write('PATCH','/projects/'+p.id+'/instruction',{body:'Project rules'},i.etag)).json().data;
 await f.write('POST','/projects/'+p.id+'/instruction/publish',{change_note:'Rules'},i.etag);
 const created=await f.write('POST','/projects/'+p.id+'/tickets',{title:'An idea'});
 assert.equal(created.statusCode,201,created.body);let c=created.json().data;assert.equal(c.state,'todo');
 const edit=await f.write('PATCH','/tickets/'+c.id,{definition:{...empty,description:'  '}},c.etag);assert.equal(edit.statusCode,200,edit.body);c=edit.json().data;
 const a=(await f.write('POST','/agents',{name:'Planner'})).json().data,s=(await f.write('POST','/projects/'+p.id+'/sessions',{agent_id:a.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
 const snap=(await f.read('/tickets/'+c.id+'/context')).json().data;
 const claim=await f.write('POST','/tickets/'+c.id+'/claim',{session_id:s.id,expected_assignment_epoch:0,snapshot_id:snap.snapshot_id},c.etag);assert.equal(claim.statusCode,201,claim.body);c=claim.json().data;
 const current=(await f.read('/tickets/'+c.id+'/context')).json().data;
 const start=await f.write('POST','/tickets/'+c.id+'/start',{snapshot_id:current.snapshot_id,expected_assignment_epoch:c.assignment_epoch,workspace_report:{host_label:'host',workspace_label:'idea',workspace_mode:'logical',checks_summary:'Checked'}},c.etag);
 assert.equal(start.statusCode,422,start.body);assert.deepEqual(start.json().error.details.related_ids,['definition.description','definition.acceptance']);
 assert.equal((await f.read('/tickets/'+c.id)).json().data.state,'todo');const exported=await f.read('/workspace/export');assert.equal(exported.statusCode,200,exported.body);const bundle=exported.json().data,target=await localFixture(t);const restored=await target.write('POST','/workspace/import/apply',{preview_hash:contentHash(bundle),import_bundle:bundle});assert.equal(restored.statusCode,200,restored.body);assert.equal((await target.read('/tickets/'+c.id)).json().data.definition.acceptance.length,0);
});
