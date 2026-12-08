import assert from 'node:assert/strict';
import {test} from 'node:test';
import {localFixture} from './local-fixture.ts';

const definition={description:'',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
test('Projects derives counts and work summary from one bounded structural read per project',async t=>{
 const f=await localFixture(t),project=(await f.write('POST','/projects',{name:'One overview',key:'OVERVIEW',default_ticket_type:'general'})).json().data;
 let scans=0;const prepare=f.store.db.prepare.bind(f.store.db);
 f.store.db.prepare=sql=>{if(/FROM tickets INDEXED BY ticket_metadata WHERE project_id=/.test(sql))scans++;return prepare(sql);};
 try{
  const response=await f.read('/projects/'+project.id);assert.equal(response.statusCode,200);assert.deepEqual(response.json().data.counts,{todo:0,in_progress:0,done:0});assert.equal(response.json().data.work_summary.effective_leaves,0);
  assert.equal(scans,1,'counts and summary must share their effective-leaf read');
 }finally{f.store.db.prepare=prepare;}
});
test('eight nested cards retain stable deep links, ninth refuses and archived ancestor blocks every descendant write',async t=>{
 const f=await localFixture(t),project=(await f.write('POST','/projects',{name:'Depth',key:'DEPTH',default_ticket_type:'general'})).json().data;
 const create=(parent_ticket_id:string|null)=>f.write('POST','/projects/'+project.id+'/tickets',{title:'Nested',type:'general',definition,parent_ticket_id,completion_gate:'work_completed',priority:'P2'});
 const cards:any[]=[];let parent:string|null=null;
 for(let depth=1;depth<=8;depth++){const response=await create(parent);assert.equal(response.statusCode,201,response.body);cards.push(response.json().data);parent=cards.at(-1).id;}
 assert.equal((await create(parent)).statusCode,422);assert.equal(f.store.db.prepare('SELECT count(*) n FROM tickets').get()!.n,8);
 const root=(await f.read('/tickets/'+cards[0].id)).json().data;assert.equal((await f.write('PATCH','/tickets/'+root.id,{archived:true},root.etag)).statusCode,200);
 const leaf=(await f.read('/tickets/'+parent)).json().data;
 for(const body of [{title:'Blocked'},{priority:'P1'},{definition:{...definition,description:'Blocked'}}])assert.equal((await f.write('PATCH','/tickets/'+leaf.id,body,leaf.etag)).statusCode,409);
 assert.equal((await create(parent)).statusCode,409);
 for(const original of cards)assert.equal((await f.read('/tickets/'+original.id)).json().data.id,original.id);
});
test('subtree move rolls back every descendant and audit event on a late failure, then moves the same stable IDs',async t=>{
 const f=await localFixture(t),p=(await f.write('POST','/projects',{name:'Atomic move',key:'MOVE',default_ticket_type:'general'})).json().data;
 const a=(await f.write('POST','/projects/'+p.id+'/nodes',{title:'A'})).json().data,b=(await f.write('POST','/projects/'+p.id+'/nodes',{title:'B'})).json().data;
 const create=async(parent_ticket_id:string|null)=>{const response=await f.write('POST','/projects/'+p.id+'/tickets',{title:'Nested',type:'general',definition,node_id:a.id,parent_ticket_id,completion_gate:'work_completed',priority:'P2'});assert.equal(response.statusCode,201,response.body);return response.json().data;};
 const root=await create(null),child=await create(root.id),leaf=await create(child.id);
 root.etag=(await f.read('/tickets/'+root.id)).json().data.etag;
 const rows=()=>f.store.db.prepare('SELECT id,node_id,record FROM tickets ORDER BY id').all(),before=rows(),eventCount=f.store.db.prepare('SELECT count(*) n FROM hierarchy_events').get()!.n;
 f.store.db.exec("CREATE TRIGGER fail_descendant_move BEFORE UPDATE OF node_id ON tickets WHEN OLD.id='"+leaf.id+"' BEGIN SELECT RAISE(ABORT,'INJECTED_MOVE_FAILURE'); END;");
 const failed=await f.write('PATCH','/tickets/'+root.id,{node_id:b.id},root.etag);assert.equal(failed.statusCode,503,failed.body);assert.deepEqual(rows(),before);assert.equal(f.store.db.prepare('SELECT count(*) n FROM hierarchy_events').get()!.n,eventCount);
 f.store.db.exec('DROP TRIGGER fail_descendant_move');
 const moved=await f.write('PATCH','/tickets/'+root.id,{node_id:b.id},root.etag);assert.equal(moved.statusCode,200,moved.body);
 for(const original of [root,child,leaf]){const card=(await f.read('/tickets/'+original.id)).json().data;assert.equal(card.id,original.id);assert.equal(card.node_id,b.id);assert.equal(card.parent_ticket_id,original.parent_ticket_id);}
});
test('classification nodes enforce same-project tree, depth, archive and stable conditional writes',async t=>{
  const f=await localFixture(t);
  const a=(await f.write('POST','/projects',{name:'A',key:'ALPHA',default_ticket_type:'general'})).json().data;
  const b=(await f.write('POST','/projects',{name:'B',key:'BRAVO',default_ticket_type:'general'})).json().data;
  const create=(parent_id:string|null,title='分类')=>f.write('POST',`/projects/${a.id}/nodes`,{title,parent_id});
  const first=await create(null);assert.equal(first.statusCode,201);const root=first.json().data;
  const child=(await create(root.id)).json().data;
  assert.equal((await f.write('PATCH',`/nodes/${root.id}`,{parent_id:child.id},root.etag)).statusCode,409);
  const foreign=(await f.write('POST',`/projects/${b.id}/nodes`,{title:'Other'})).json().data;
  assert.equal((await create(foreign.id)).statusCode,404);
  let deepest=child;
  for(let depth=3;depth<=8;depth++){const result=await create(deepest.id);assert.equal(result.statusCode,201);deepest=result.json().data;}
  assert.equal((await create(deepest.id)).statusCode,422);
  assert.equal((await f.read(`/projects/${a.id}/nodes`)).json().data.length,8);
  const archived=await f.write('PATCH',`/nodes/${root.id}`,{archived:true},root.etag);assert.equal(archived.statusCode,200);
  assert.equal((await create(child.id)).statusCode,409);
  assert.equal((await f.read(`/projects/${a.id}/nodes`)).json().data.length,0);
  const restored=await f.write('PATCH',`/nodes/${root.id}`,{archived:false},archived.headers.etag);assert.equal(restored.statusCode,200);
  assert.equal((await f.write('PATCH',`/nodes/${root.id}`,{title:'stale'},root.etag)).statusCode,412);
});

test('metadata edits preserve accepted ancestors while scope progress counts effective descendant leaves',async t=>{
  const f=await localFixture(t);
  const p=(await f.write('POST','/projects',{name:'Progress',key:'PROGRESS',default_ticket_type:'general'})).json().data;
  const node=(await f.write('POST',`/projects/${p.id}/nodes`,{title:'Root'})).json().data;
  const childNode=(await f.write('POST',`/projects/${p.id}/nodes`,{title:'Child',parent_id:node.id})).json().data;
  const body={title:'Card',type:'general',definition,completion_gate:'work_completed',priority:'P2'};
  const parent=(await f.write('POST',`/projects/${p.id}/tickets`,{...body,node_id:childNode.id})).json().data;
  const one=(await f.write('POST',`/projects/${p.id}/tickets`,{...body,parent_ticket_id:parent.id})).json().data;
  const two=(await f.write('POST',`/projects/${p.id}/tickets`,{...body,parent_ticket_id:parent.id})).json().data;
  function setState(id:string,state:string,closed=false){const row=f.store.db.prepare('SELECT record FROM tickets WHERE id=?').get(id)!;const card=JSON.parse(String(row.record));card.state=state;card.board_column=state==='done'?'done':'todo';card.closure_valid=closed;f.store.db.prepare('UPDATE tickets SET record=? WHERE id=?').run(JSON.stringify(card),id);}
  setState(parent.id,'done',true);setState(one.id,'done');
  const rename=await f.write('PATCH',`/nodes/${node.id}`,{title:'Renamed'},node.etag);assert.equal(rename.statusCode,200);
  const untouched=(await f.read(`/tickets/${parent.id}`)).json().data;assert.equal(untouched.state,'done');assert.equal(untouched.closure_valid,true);
  const leaf=(await f.read(`/tickets/${two.id}`)).json().data;
  assert.equal((await f.write('PATCH',`/tickets/${two.id}`,{priority:'P1'},leaf.etag)).statusCode,200);
  assert.equal((await f.read(`/tickets/${parent.id}`)).json().data.state,'done');
  const progress=await f.read(`/projects/${p.id}/progress?node_id=${node.id}`);assert.equal(progress.statusCode,200);assert.equal(progress.json().data.total_leaves,2);assert.equal(progress.json().data.done_leaves,1);
  setState(one.id,'cancelled');setState(two.id,'cancelled');
  const empty=(await f.read(`/projects/${p.id}/progress?node_id=${node.id}`)).json().data;assert.equal(empty.total_leaves,0);assert.equal(empty.ratio,null);
});

test('nested backlog cards inherit node scope and reject active/cyclic/foreign structures atomically',async t=>{
  const f=await localFixture(t);
  const project=(await f.write('POST','/projects',{name:'Nested',key:'NEST',default_ticket_type:'general'})).json().data;
  const foreign=(await f.write('POST','/projects',{name:'Other',key:'OTHER',default_ticket_type:'general'})).json().data;
  const node=(await f.write('POST',`/projects/${project.id}/nodes`,{title:'资料'})).json().data;
  const body={title:'卡片',type:'general',definition,completion_gate:'work_completed',priority:'P2'};
  const create=(extra:object={})=>f.write('POST',`/projects/${project.id}/tickets`,{...body,...extra});
  const first=await create({node_id:node.id});assert.equal(first.statusCode,201);const parent=first.json().data;assert.equal(parent.key,'NEST-001');assert.equal(parent.state,'backlog');
  const child=(await create({parent_ticket_id:parent.id})).json().data;assert.equal(child.node_id,node.id);
  const grandchild=(await create({parent_ticket_id:child.id})).json().data;
  parent.etag=(await f.read(`/tickets/${parent.id}`)).headers.etag;
  assert.equal((await f.read(`/tickets/${parent.id}/children`)).json().data.length,1);
  assert.equal((await f.write('PATCH',`/tickets/${parent.id}`,{parent_ticket_id:grandchild.id},parent.etag)).statusCode,409);
  const outside=(await f.write('POST',`/projects/${foreign.id}/tickets`,body)).json().data;
  assert.equal((await create({parent_ticket_id:outside.id})).statusCode,404);
  assert.equal((await create({parent_ticket_id:parent.id,definition:{...definition,depends_on_ids:[parent.id]}})).statusCode,409);
  f.store.db.prepare('UPDATE tickets SET active_execution_id=? WHERE id=?').run('active-test-execution',grandchild.id);
  const rename=await f.write('PATCH',`/nodes/${node.id}`,{title:'Renamed while active',parent_id:null},node.etag);assert.equal(rename.statusCode,200);
  const events=f.store.db.prepare('SELECT count(*) AS n FROM hierarchy_events').get()!.n;
  assert.equal((await f.write('PATCH',`/nodes/${node.id}`,{archived:true},rename.headers.etag)).statusCode,409);
  assert.equal((await f.write('PATCH',`/tickets/${parent.id}`,{archived:true},parent.etag)).statusCode,409);
  assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM hierarchy_events').get()!.n,events);
  assert.equal((await f.read(`/tickets/${parent.id}`)).json().data.archived,false);
  const projectInfo=await f.read(`/projects/${project.id}`);assert.deepEqual(projectInfo.json().data.counts,{todo:1,in_progress:0,done:0});
  assert.equal((await f.write('PATCH',`/projects/${project.id}`,{archived:true},projectInfo.headers.etag)).statusCode,409);
});
test('classification ranks remain safe integers and appended nodes follow existing positions',async t=>{const f=await localFixture(t),p=(await f.write('POST','/projects',{name:'Ranks',key:'RANKS',default_ticket_type:'general'})).json().data,path='/projects/'+p.id+'/nodes',a=(await f.write('POST',path,{title:'A',position:8192})).json().data,b=(await f.write('POST',path,{title:'B'})).json().data;assert.ok(b.position>a.position);assert.equal((await f.write('POST',path,{title:'Unsafe',position:Number.MAX_SAFE_INTEGER+1})).statusCode,422);assert.equal((await f.write('PATCH','/nodes/'+a.id,{position:Number.MAX_SAFE_INTEGER+1},a.etag)).statusCode,422);});
