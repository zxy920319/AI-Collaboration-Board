import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash,randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC-1',text:'Checked',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
test('Spec drafts preserve Chinese text and publish immutable revisions with replay-safe hashes',async t=>{
 const f=await localFixture(t);const p=(await f.write('POST','/projects',{name:'Specs',key:'SPEC',default_ticket_type:'general'})).json().data;
 const source='# 中文要求\n\n保留原文与空行。\n';const create=await f.write('POST',`/projects/${p.id}/specs/import`,{title:'需求',body:source,source_reference_id:null,language:'zh-CN'});assert.equal(create.statusCode,201);let doc=create.json().data;assert.equal(doc.draft_body,source);assert.equal(doc.published_revision,null);
 const key=randomUUID(),etag=doc.etag;const publish=await f.write('POST',`/specs/${doc.id}/publish`,{change_note:'初版'},etag,key);assert.equal(publish.statusCode,200);const v1=publish.json().data;assert.equal(v1.body,source);assert.equal(v1.sha256,createHash('sha256').update(source).digest('hex'));
 assert.equal((await f.write('POST',`/specs/${doc.id}/publish`,{change_note:'初版'},etag,key)).json().data.id,v1.id);
 doc=(await f.read(`/specs/${doc.id}`)).json().data;assert.equal(doc.published_revision,1);
 doc=(await f.write('PATCH',`/specs/${doc.id}`,{body:'第二版'},doc.etag)).json().data;
 assert.equal((await f.read(`/specs/${doc.id}/revisions/1`)).json().data.body,source);
 const v2=(await f.write('POST',`/specs/${doc.id}/publish`,{change_note:'修订'},doc.etag)).json().data;assert.equal(v2.revision,2);assert.notEqual(v1.sha256,v2.sha256);
 assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM spec_revisions').get()!.n,2);
});
test('Spec references enforce scope, five maximum, publication and unfinished archive guards',async t=>{
 const f=await localFixture(t);const p=(await f.write('POST','/projects',{name:'Specs',key:'SPEC',default_ticket_type:'general'})).json().data;
 const other=(await f.write('POST','/projects',{name:'Other',key:'OTHER',default_ticket_type:'general'})).json().data;
 const foreign=(await f.write('POST',`/projects/${other.id}/specs`,{title:'Foreign',body:'Text'})).json().data;
 const docs=[];for(let i=0;i<6;i++)docs.push((await f.write('POST',`/projects/${p.id}/specs`,{title:'Spec '+i,body:'Draft '+i})).json().data);
 const body={title:'Card',type:'general',definition,completion_gate:'work_completed',priority:'P2'};
 assert.equal((await f.write('POST',`/projects/${p.id}/tickets`,{...body,definition:{...definition,spec_ids:[foreign.id]}})).statusCode,404);
 assert.equal((await f.write('POST',`/projects/${p.id}/tickets`,{...body,definition:{...definition,spec_ids:docs.map(doc=>doc.id)}})).statusCode,422);
 const cardResponse=await f.write('POST',`/projects/${p.id}/tickets`,{...body,definition:{...definition,spec_ids:[docs[0].id]}});assert.equal(cardResponse.statusCode,201);const card=cardResponse.json().data;
 assert.equal((await f.write('PATCH',`/specs/${docs[0].id}`,{archived:true},docs[0].etag)).statusCode,409);
 assert.equal((await f.write('POST',`/projects/${p.id}/specs/import`,{title:'Unknown source',body:'Text',language:'en',source_reference_id:randomUUID()})).statusCode,404);
 await f.write('POST',`/tickets/${card.id}/transition`,{action:'cancel',reason:'No longer needed'},card.etag);
 assert.equal((await f.write('PATCH',`/specs/${docs[0].id}`,{archived:true},docs[0].etag)).statusCode,200);
});

test('publishing invalidates referencing active contexts only and database forbids historical revision mutation',async t=>{
 const f=await localFixture(t);const p=(await f.write('POST','/projects',{name:'Specs',key:'SPEC',default_ticket_type:'general'})).json().data;
 const spec=(await f.write('POST',`/projects/${p.id}/specs`,{title:'Rules',body:'Version one'})).json().data;
 const create=(refs:string[])=>f.write('POST',`/projects/${p.id}/tickets`,{title:'Active',type:'general',definition:{...definition,spec_ids:refs},completion_gate:'work_completed',priority:'P2'});
 const linked=(await create([spec.id])).json().data,unrelated=(await create([])).json().data;
 for(const c of [linked,unrelated]){c.state='in_progress';c.board_column='in_progress';f.store.db.prepare('UPDATE tickets SET record=?,active_execution_id=? WHERE id=?').run(JSON.stringify(c),'reserved-'+c.id,c.id);}
 assert.equal((await f.write('POST',`/specs/${spec.id}/publish`,{change_note:'Release'},spec.etag)).statusCode,200);
 const changed=(await f.read(`/tickets/${linked.id}`)).json().data,unchanged=(await f.read(`/tickets/${unrelated.id}`)).json().data;
 assert.equal(changed.attention.kind,'context_changed');assert.equal(changed.state,'in_progress');assert.equal(unchanged.etag,unrelated.etag);assert.equal(changed.task_version,1);
 assert.throws(()=>f.store.db.prepare('UPDATE spec_revisions SET body=? WHERE document_id=?').run('tampered',spec.id),/IMMUTABLE_REVISION/);
 assert.throws(()=>f.store.db.prepare('DELETE FROM spec_revisions WHERE document_id=?').run(spec.id),/IMMUTABLE_REVISION/);
});

test('code preparation rejects unpublished referenced Specs and list cursors expire after a draft edit',async t=>{
 const f=await localFixture(t);let p=(await f.write('POST','/projects',{name:'Specs',key:'SPEC',default_ticket_type:'code'})).json().data;
 p=(await f.write('PATCH',`/projects/${p.id}`,{repository:{canonical_url:'https://example.invalid/repo',integration_branch:'main'}},p.etag)).json().data;
 const docs=[];for(let i=0;i<3;i++)docs.push((await f.write('POST',`/projects/${p.id}/specs`,{title:'Spec '+i,body:'Draft'})).json().data);
 const card=(await f.write('POST',`/projects/${p.id}/tickets`,{title:'Code',type:'code',definition:{...definition,spec_ids:[docs[0].id]},completion_gate:'work_completed',priority:'P2'})).json().data;
 assert.equal((await f.write('POST',`/tickets/${card.id}/transition`,{action:'prepare'},card.etag)).statusCode,422);
 await f.write('POST',`/specs/${docs[0].id}/publish`,{change_note:'Ready'},docs[0].etag);
 assert.equal((await f.write('POST',`/tickets/${card.id}/transition`,{action:'prepare'},card.etag)).statusCode,200);
 const first=(await f.read(`/projects/${p.id}/specs?limit=1`)).json();assert.equal(first.page.has_more,true);
 assert.equal((await f.read(`/projects/${p.id}/specs?limit=1&cursor=${first.page.next_cursor}`)).statusCode,200);
 await f.write('PATCH',`/specs/${docs[1].id}`,{body:'Changed'},docs[1].etag);
 assert.equal((await f.read(`/projects/${p.id}/specs?limit=1&cursor=${first.page.next_cursor}`)).statusCode,409);
});

test('published immutable text canonicalizes CRLF to LF and preserves trailing whitespace',async t=>{
 const f=await localFixture(t);const p=(await f.write('POST','/projects',{name:'LF',key:'LINES',default_ticket_type:'general'})).json().data;
 const source='中文  \r\nsecond\rthird\n';const doc=(await f.write('POST',`/projects/${p.id}/specs`,{title:'Lines',body:source})).json().data;assert.equal(doc.draft_body,source);
 const published=(await f.write('POST',`/specs/${doc.id}/publish`,{change_note:'Canonical LF'},doc.etag)).json().data;assert.equal(published.body,'中文  \nsecond\nthird\n');assert.equal(published.sha256,createHash('sha256').update(published.body).digest('hex'));
});
