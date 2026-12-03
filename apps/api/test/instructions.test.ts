import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash,randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
test('Instructions have one project authority, explicit LF-normalized immutable owner publication and replay',async t=>{
 const f=await localFixture(t);const p=(await f.write('POST','/projects',{name:'Authority',key:'RULES',default_ticket_type:'general'})).json().data;
 const path=`/projects/${p.id}/instruction`;let read=await f.read(path);assert.equal(read.statusCode,200);let doc=read.json().data;assert.equal(doc.published,null);assert.equal(doc.project_id,p.id);
 const body='唯一原件  \r\n下一行\r\n';doc=(await f.write('PATCH',path,{body},doc.etag)).json().data;assert.equal(doc.draft_body,body);assert.equal(doc.published,null);
 const old=doc.etag,key=randomUUID();const publish=await f.write('POST',path+'/publish',{change_note:'正式规则'},old,key);assert.equal(publish.statusCode,200);const v1=publish.json().data;assert.equal(v1.body,'唯一原件  \n下一行\n');assert.equal(v1.sha256,createHash('sha256').update(v1.body).digest('hex'));assert.equal(v1.document_kind,'instruction');
 assert.equal((await f.write('POST',path+'/publish',{change_note:'正式规则'},old,key)).json().data.id,v1.id);
 doc=(await f.read(path)).json().data;assert.equal(doc.published.id,v1.id);
 doc=(await f.write('PATCH',path,{body:'新草稿'},doc.etag)).json().data;assert.equal(doc.published.id,v1.id);
 await f.write('POST',path+'/publish',{change_note:'第二版'},doc.etag);
 assert.equal((await f.read(path+'/revisions/1')).json().data.body,v1.body);assert.equal((await f.read(path)).json().data.published.revision,2);
 assert.throws(()=>f.store.db.prepare('UPDATE instruction_revisions SET body=? WHERE project_id=?').run('tampered',p.id),/IMMUTABLE_REVISION/);
 assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM instructions WHERE project_id=?').get(p.id)!.n,1);
});

test('Instructions publication invalidates only this project active contexts; draft reads never create acknowledgements',async t=>{
 const f=await localFixture(t);const p=(await f.write('POST','/projects',{name:'Authority',key:'RULES',default_ticket_type:'general'})).json().data,other=(await f.write('POST','/projects',{name:'Other',key:'OTHER',default_ticket_type:'general'})).json().data;
 const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
 const created=[];for(const project of [p,other])created.push((await f.write('POST',`/projects/${project.id}/tickets`,{title:'Active',type:'general',definition,completion_gate:'work_completed',priority:'P2'})).json().data);
 for(const c of created){c.state='in_progress';c.board_column='in_progress';f.store.db.prepare('UPDATE tickets SET record=?,active_execution_id=? WHERE id=?').run(JSON.stringify(c),'reserved-'+c.id,c.id);}
 const path=`/projects/${p.id}/instruction`;let doc=(await f.read(path)).json().data;doc=(await f.write('PATCH',path,{body:'Rules'},doc.etag)).json().data;
 assert.equal((await f.write('POST',path+'/publish',{change_note:' '},doc.etag)).statusCode,422);
 await f.write('POST',path+'/publish',{change_note:'Publish'},doc.etag);
 assert.equal((await f.read(`/tickets/${created[0].id}`)).json().data.attention.kind,'context_changed');assert.equal((await f.read(`/tickets/${created[1].id}`)).json().data.etag,created[1].etag);
 const count=f.store.db.prepare('SELECT count(*) AS n FROM hierarchy_events').get()!.n;await f.read(path);await f.read(path);assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM hierarchy_events').get()!.n,count);
});
