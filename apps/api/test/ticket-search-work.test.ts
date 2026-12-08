import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localFixture} from './local-fixture.ts';
import {searchTicketIds} from '../src/local/ticket-meta.ts';
async function setup(t:any){
 const f=await localFixture(t),p=(await f.write('POST','/projects',{name:'Search work budget',key:'SEARCHWORK',default_ticket_type:'general'})).json().data;
 const cards=[];for(let i=0;i<30;i++)cards.push((await f.write('POST','/projects/'+p.id+'/tickets',{title:'Original '+i,type:'general',definition:{description:'Original body '+i+' 中文',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})).json().data);
 return {...f,p,cards};
}
function normalizedWork(run:()=>unknown){const original=String.prototype.normalize;let work=0;String.prototype.normalize=function(this:string,form?:string){work++;return original.call(this,form);};try{run();return work;}finally{String.prototype.normalize=original;}}
test('unchanged search text and a priority-only update avoid whole-project renormalization',async t=>{
 const f=await setup(t);assert.equal(searchTicketIds(f.store,f.p.id,'original')!.size,30);
 assert.ok(normalizedWork(()=>assert.equal(searchTicketIds(f.store,f.p.id,'original')!.size,30))<10);
 f.store.db.prepare("UPDATE tickets SET record=json_set(record,'$.priority','P1','$.row_version',ticket_revision+1) WHERE id=?").run(f.cards[0].id);
 assert.ok(normalizedWork(()=>assert.equal(searchTicketIds(f.store,f.p.id,'original')!.size,30))<15);
});
test('text cache observes direct audited edits, new rows and rollback sequence reuse',async t=>{
 const f=await setup(t),id=f.cards[0].id;assert.equal(searchTicketIds(f.store,f.p.id,'original')!.size,30);
 const edit=f.store.db.prepare("UPDATE tickets SET record=json_set(record,'$.definition.description',?,'$.row_version',ticket_revision+1) WHERE id=?");
 edit.run('Fresh Ｎｅｅｄｌｅ',id);assert.deepEqual([...searchTicketIds(f.store,f.p.id,'needle')!],[id]);
 f.store.db.exec('BEGIN');edit.run('Rolled back marker',id);assert.ok(searchTicketIds(f.store,f.p.id,'rolled back')!.has(id));f.store.db.exec('ROLLBACK');
 edit.run('Committed replacement marker',id);assert.equal(searchTicketIds(f.store,f.p.id,'rolled back')!.size,0);assert.ok(searchTicketIds(f.store,f.p.id,'committed replacement')!.has(id));
 assert.equal(searchTicketIds(f.store,f.p.id,'original')!.size,30); // unchanged titles still match
});
test('one summary page reads excerpts in a bounded batch instead of compiling one query per card',async t=>{
 const f=await setup(t),db=f.store.db,prepare=db.prepare.bind(db);let bodyReads=0;
 db.prepare=((sql:string)=>{if(sql.includes('description')&&sql.includes('excerpt'))bodyReads++;return prepare(sql);}) as typeof db.prepare;
 try{const response=await f.read('/projects/'+f.p.id+'/ticket-index?limit=100');assert.equal(response.statusCode,200,response.body);assert.equal(response.json().data.length,30);assert.ok(response.json().data.every((c:any)=>c.description_excerpt.startsWith('Original body')));assert.ok(bodyReads<=2,'excerpt statements '+bodyReads);}finally{db.prepare=prepare;}
});

test('oversize caches fall back to complete matching and bounded event windows rebuild safely',async t=>{
 const {createTicketSearcher}=await import('../src/local/ticket-search.ts');const f=await setup(t);
 const tiny=createTicketSearcher({maxBytes:1});assert.equal(tiny(f.store,f.p.id,'ｏｒｉｇｉｎａｌ')!.size,30);
 f.store.db.prepare("UPDATE tickets SET record=json_set(record,'$.definition.description','New body marker','$.row_version',ticket_revision+1) WHERE id=?").run(f.cards[0].id);
 assert.deepEqual([...tiny(f.store,f.p.id,'new body marker')!],[f.cards[0].id]);
 const shortHistory=createTicketSearcher({maxEvents:1});assert.equal(shortHistory(f.store,f.p.id,'original')!.size,30);
 f.store.db.prepare("UPDATE tickets SET record=json_set(record,'$.definition.description','Many changed markers','$.row_version',ticket_revision+1)").run();
 assert.equal(shortHistory(f.store,f.p.id,'many changed')!.size,30);
 f.store.db.prepare('DELETE FROM tickets WHERE id=?').run(f.cards[0].id);assert.equal(shortHistory(f.store,f.p.id,'many changed')!.size,29);
});
test('bounded search caches isolate stores even when restored project and ticket IDs match',async t=>{
 const {openStore}=await import('../src/local/store.ts'),f=await setup(t),other=openStore(':memory:');t.after(()=>other.close());
 assert.equal(searchTicketIds(f.store,f.p.id,'original')!.size,30);
 for(const table of ['projects','tickets']){
  const columns=other.db.prepare('PRAGMA table_info('+table+')').all().map(row=>String(row.name)),select=f.store.db.prepare('SELECT '+columns.join(',')+' FROM '+table),insert=other.db.prepare('INSERT INTO '+table+' ('+columns.join(',')+') VALUES ('+columns.map(()=>'?').join(',')+')');
  for(const row of select.all()){if(table==='projects')row.workspace_id=other.identity.workspace_id;insert.run(...columns.map(column=>row[column]!));}
 }
 other.db.prepare("UPDATE tickets SET record=json_set(record,'$.title','Other store title','$.definition.description','Isolated store body')").run();
 assert.equal(searchTicketIds(other,f.p.id,'original')!.size,0);assert.equal(searchTicketIds(other,f.p.id,'isolated store')!.size,30);assert.equal(searchTicketIds(f.store,f.p.id,'original')!.size,30);
});
