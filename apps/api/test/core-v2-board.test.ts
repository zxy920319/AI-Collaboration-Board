import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {localFixture} from './local-fixture.ts';

const fixture = JSON.parse(readFileSync(new URL('../../../api/compat/board-hierarchy.json', import.meta.url), 'utf8'));

test('legacy board fixture preserves nesting and archive history and rejects cycles', async t => {
  const local = await localFixture(t);
  const create = async (path: string, input: object) => {
    const response = await local.write('POST', path, input);
    assert.equal(response.statusCode, 201, response.body);
    return response.json().data;
  };
  const project = await create('/projects', {name:'Parity', key:fixture.projectKey, default_ticket_type:'general'});
  const root = '/projects/'+project.id;
  const node = await create(root+'/nodes',{title:'Class'});
  const parent = await create(root+'/tickets',{title:'Parent',node_id:node.id});
  const child = await create(root+'/tickets',{title:'Child',parent_ticket_id:parent.id});
  assert.equal(child.node_id,node.id);
  assert.deepEqual([parent.key,child.key],fixture.expectedKeys);
  const current = (await local.read('/tickets/'+parent.id)).json().data;
  const rejected = await local.write('PATCH','/tickets/'+parent.id,{parent_ticket_id:child.id},current.etag);
  assert.equal(rejected.statusCode,409,rejected.body);
  assert.equal(rejected.json().error.code,fixture.cycle);
  const list = async (path: string) => (await local.read(path)).json().data;
  assert.deepEqual((await list(root+'/tickets')).map((record: {id:string})=>record.id),[parent.id]);
  assert.deepEqual((await list('/tickets/'+parent.id+'/children')).map((record: {id:string})=>record.id),[child.id]);

  const archive = await local.write('PATCH','/nodes/'+node.id,{archived:true},node.etag);
  assert.equal(archive.statusCode,200,archive.body);
  assert.deepEqual(await list(root+'/tickets'),[]);
  const retained = (await local.read('/tickets/'+child.id)).json().data;
  assert.equal(retained.key,child.key);
  assert.equal(retained.parent_ticket_id,parent.id);
  const restore = await local.write('PATCH','/nodes/'+node.id,{archived:false},archive.json().data.etag);
  assert.equal(restore.statusCode,200,restore.body);
  assert.deepEqual((await list('/tickets/'+parent.id+'/children')).map((record: {id:string})=>record.id),[child.id]);
  const actions = local.store.db.prepare('SELECT action FROM hierarchy_events WHERE project_id=? ORDER BY sequence').all(project.id).map(row=>row.action);
  assert.deepEqual(actions,fixture.history);
});
