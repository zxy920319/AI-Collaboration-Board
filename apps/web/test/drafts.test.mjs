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

test('global flush retries a transient failed save with the exact original pending command',async()=>{
 let fail=true;const writes=[],original=JSON.stringify({pending:{idempotency_key:'original-key',body:{text:'Original\r\ncommand'}},uncertain:true});
 const drafts=createDrafts(async(key,value)=>{writes.push([key,value]);if(fail)throw Error('owned temporary failure');});
 await assert.rejects(drafts.set('pending',original),/owned temporary failure/);fail=false;
 await drafts.flush();assert.deepEqual(writes,[['pending',original],['pending',original]]);assert.equal(drafts.get('pending'),original);
 await drafts.flush();assert.equal(writes.length,2);
});

test('persistent storage failure still blocks flush and retains the unsaved original',async()=>{
 let attempts=0;const drafts=createDrafts(async()=>{attempts++;throw Error('owned permanent failure');});
 await assert.rejects(drafts.set('one','Keep this exact draft'),/owned permanent failure/);
 await assert.rejects(drafts.flush(),/owned permanent failure/);await assert.rejects(drafts.flush('one'),/owned permanent failure/);
 assert.equal(attempts,3);assert.equal(drafts.get('one'),'Keep this exact draft');
});

test('a successful newer value supersedes a failed old save without replaying old text',async()=>{
 const writes=[];const drafts=createDrafts(async(key,value)=>{writes.push([key,value]);if(value==='old')throw Error('owned old failure');});
 await assert.rejects(drafts.set('one','old'),/owned old failure/);await drafts.set('one','new');await drafts.flush();
 assert.deepEqual(writes,[['one','old'],['one','new']]);assert.equal(drafts.get('one'),'new');
});

test('late success of an older write cannot clear a newer pending write from the flush gate',async()=>{
 let enterOld,enterNew,releaseOld,releaseNew;
 const oldStarted=new Promise(r=>enterOld=r),newStarted=new Promise(r=>enterNew=r),oldGate=new Promise(r=>releaseOld=r),newGate=new Promise(r=>releaseNew=r);
 const drafts=createDrafts(async(_key,value)=>{if(value==='old'){enterOld();await oldGate;}else{enterNew();await newGate;}});
 const old=drafts.set('one','old');await oldStarted;const latest=drafts.set('one','new');releaseOld();await newStarted;await old;
 let flushed=false;const waiting=drafts.flush().then(()=>{flushed=true;});await Promise.resolve();assert.equal(flushed,false);
 releaseNew();await latest;await waiting;assert.equal(drafts.get('one'),'new');
});

test('a failed deletion retries the exact null operation rather than restoring removed content',async()=>{
 let fail=false;const writes=[],drafts=createDrafts(async(key,value)=>{writes.push([key,value]);if(fail)throw Error('owned deletion failure');});
 await drafts.set('one','old');fail=true;await assert.rejects(drafts.set('one',null),/owned deletion failure/);assert.equal(drafts.get('one'),null);
 fail=false;await drafts.flush();assert.deepEqual(writes,[['one','old'],['one',null],['one',null]]);assert.equal(drafts.get('one'),null);
});

for(const [mode,newKey] of [['key','one'],['global','one'],['global','two']])test(mode+' flush started before a newer '+newKey+' write cannot authorize leaving before it is durable',async()=>{
 let enterOld,enterNew,releaseOld,releaseNew;
 const oldStarted=new Promise(r=>enterOld=r),newStarted=new Promise(r=>enterNew=r),oldGate=new Promise(r=>releaseOld=r),newGate=new Promise(r=>releaseNew=r);
 const drafts=createDrafts(async(_key,value)=>{if(value==='old'){enterOld();await oldGate;}else{enterNew();await newGate;throw Error('owned newer save failure');}});
 const first=drafts.set('one','old');await oldStarted;
 const flush=mode==='key'?drafts.flush('one'):drafts.flush(),outcome=flush.then(()=>null,error=>error.message);
 const latest=drafts.set(newKey,'new');releaseOld();await newStarted;releaseNew();
 await first;await assert.rejects(latest,/owned newer save failure/);
 assert.equal(await outcome,'owned newer save failure');assert.equal(drafts.get(newKey),'new');
});
