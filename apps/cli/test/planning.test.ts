import assert from 'node:assert/strict';
import {test} from 'node:test';
import {commandFixture} from './command-fixture.ts';
test('CLI explicitly synchronizes local decisions, preserves existing requirements and reads PR records back',{skip:process.platform!=='win32'},async t=>{
 const f=await commandFixture(t),id=f.ticket.id;await f.cmd('context',id);await f.cmd('claim',id);
 const saved=await f.cmd('ticket-update',id,'--from-file',f.file({definition:{description:'Confirmed local discussion'}}),'--reason','User requested Board update');assert.equal(saved.readback.definition.description,'Confirmed local discussion');assert.deepEqual(saved.readback.definition.acceptance,f.ticket.definition.acceptance);
 const pr=await f.cmd('pr-update',id,'--from-file',f.file({url:'https://example.invalid/pull/1',state:'open',summary:'Implemented confirmed work',tests:[],remaining:['Pending merge']}));assert.equal(pr.readback.length,1);assert.equal(pr.readback[0].id,pr.result.id);assert.equal((await f.cmd('ticket',id)).state,'todo');
});
