import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createDrafts} from '../src/drafts.js';

test('draft flush waits for native durable acknowledgement and retains memory on failure',async()=>{
  let release;let fail=false;
  const drafts=createDrafts(async()=>{if(fail)throw new Error('disk full');await new Promise(resolve=>{release=resolve;});});
  drafts.set('one','original');let flushed=false;const flush=drafts.flush('one').then(()=>{flushed=true;});
  await new Promise(resolve=>setImmediate(resolve));assert.equal(flushed,false);release();await flush;
  fail=true;drafts.set('one','retained');await assert.rejects(drafts.flush('one'),/disk full/);assert.equal(drafts.get('one'),'retained');
});
