import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
const definition={description:'Read the source',scope:['Docs'],out_of_scope:[],acceptance:[{id:'AC-1',text:'Summary verified',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
async function setup(t:Parameters<typeof localFixture>[0]){const f=await localFixture(t);const project=(await f.write('POST','/projects',{name:'Ready',key:'READY',default_ticket_type:'general'})).json().data;const create=(extra:object={})=>f.write('POST',`/projects/${project.id}/tickets`,{title:'Read',type:'general',definition,completion_gate:'work_completed',priority:'P2',...extra});return {...f,project,create};}
test('prepare reports missing fields and code repository without partial writes',async t=>{
 const f=await setup(t);const card=(await f.create({definition:{...definition,description:'',acceptance:[]}})).json().data;
 const result=await f.write('POST',`/tickets/${card.id}/transition`,{action:'prepare'},card.etag);assert.equal(result.statusCode,422);assert.equal(result.json().error.details.field,'definition.description');
 assert.equal((await f.read(`/tickets/${card.id}`)).json().data.state,'backlog');
 const code=(await f.create({type:'code'})).json().data;const missing=await f.write('POST',`/tickets/${code.id}/transition`,{action:'prepare'},code.etag);assert.equal(missing.statusCode,422);assert.equal(missing.json().error.details.field,'repository');
 const current=(await f.read(`/projects/${f.project.id}`)).json().data;
 await f.write('PATCH',`/projects/${current.id}`,{repository:{canonical_url:'https://example.invalid/repo',integration_branch:'main'}},current.etag);
 assert.equal((await f.read(`/projects/${current.id}`)).json().data.repository.integration_branch,'main');
 assert.equal((await f.write('POST',`/tickets/${code.id}/transition`,{action:'prepare'},code.etag)).statusCode,200);
});
test('owner state commands preserve definitions and replay once; blocked origin and reopen reasons are enforced',async t=>{
 const f=await setup(t);let card=(await f.create()).json().data;const path=`/tickets/${card.id}/transition`;const original=card.etag,key=randomUUID();
 card=(await f.write('POST',path,{action:'prepare'},original,key)).json().data;assert.equal(card.state,'todo');assert.equal(card.task_version,1);
 const count=f.store.db.prepare('SELECT count(*) AS n FROM hierarchy_events').get()!.n;
 assert.equal((await f.write('POST',path,{action:'prepare'},original,key)).json().meta.replayed,true);assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM hierarchy_events').get()!.n,count);
 assert.equal((await f.write('POST',path,{action:'block_before_start'},card.etag)).statusCode,422);
 card=(await f.write('POST',path,{action:'block_before_start',reason:'Waiting for document',unblock_condition:'Document received'},card.etag)).json().data;assert.equal(card.state,'blocked');assert.equal(card.board_column,'todo');
 card=(await f.write('POST',path,{action:'unblock_before_start'},card.etag)).json().data;assert.equal(card.state,'todo');
 card=(await f.write('POST',path,{action:'cancel',reason:'Scope changed'},card.etag)).json().data;assert.equal(card.state,'cancelled');
 assert.equal((await f.write('POST',path,{action:'reopen'},card.etag)).statusCode,422);
 card=(await f.write('POST',path,{action:'reopen',reason:'Needed again'},card.etag)).json().data;assert.equal(card.state,'todo');assert.equal(card.closure_valid,false);
 assert.equal((await f.write('POST',path,{action:'prepare'},card.etag)).statusCode,409);
 f.store.db.prepare('UPDATE tickets SET active_execution_id=? WHERE id=?').run('reserved',card.id);
 assert.equal((await f.write('POST',path,{action:'cancel',reason:'Stop'},card.etag)).statusCode,409);
});
test('competing dependency edges cannot commit a cycle; definition edits invalidate context',async t=>{
 const f=await setup(t);const a=(await f.create()).json().data,b=(await f.create()).json().data;
 const results=await Promise.all([f.write('PATCH',`/tickets/${a.id}`,{definition:{...definition,depends_on_ids:[b.id]}},a.etag),f.write('PATCH',`/tickets/${b.id}`,{definition:{...definition,depends_on_ids:[a.id]}},b.etag)]);assert.deepEqual(results.map(r=>r.statusCode).sort(),[200,409]);
 const changed=(await f.read(`/tickets/${a.id}`)).json().data;assert.equal(changed.task_version,2);
 const invalidations=f.store.db.prepare("SELECT count(*) AS n FROM hierarchy_events WHERE object_id=? AND action='context.invalidated'").get(a.id)!.n;assert.equal(invalidations,1);
});

test('reasoned reopen preserves done downstream and marks dependency change; terminal definitions require reopen',async t=>{
 const f=await setup(t);const dependency=(await f.create()).json().data,downstream=(await f.create({definition:{...definition,depends_on_ids:[dependency.id]}})).json().data;
 for(const c of [dependency,downstream]){c.state='done';c.board_column='done';c.closure_valid=true;f.store.db.prepare('UPDATE tickets SET record=? WHERE id=?').run(JSON.stringify(c),c.id);}
 assert.equal((await f.write('PATCH',`/tickets/${dependency.id}`,{title:'Changed after done'},dependency.etag)).statusCode,409);
 assert.equal((await f.write('POST',`/tickets/${dependency.id}/transition`,{action:'cancel',reason:'No'},dependency.etag)).statusCode,409);
 const reopen=await f.write('POST',`/tickets/${dependency.id}/transition`,{action:'reopen',reason:'Additional verification'},dependency.etag);assert.equal(reopen.statusCode,200);
 const latest=(await f.read(`/tickets/${downstream.id}`)).json().data;assert.equal(latest.state,'done');assert.equal(latest.attention.kind,'context_changed');assert.equal(latest.closure_valid,true);
 assert.equal((await f.read(`/tickets/${dependency.id}`)).json().data.task_version,1);
});
