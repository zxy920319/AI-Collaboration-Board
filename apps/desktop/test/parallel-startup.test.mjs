import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startDesktopSession} from '../upgrade-recovery.mjs';
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const turn=()=>new Promise(resolve=>setImmediate(resolve));

test('native startup overlaps preparation and server readiness but opens no business page until both succeed',async()=>{
 const server=gate(),browser=gate(),calls=[],prepared={close:async()=>calls.push('close')},runtime={stop:async()=>calls.push('stop')};
 const session=startDesktopSession({dataDirectory:'owned',start:async()=>{calls.push('start');await server.promise;return runtime;},prepare:async()=>{calls.push('prepare');await browser.promise;return prepared;},open:async(actual,options)=>{calls.push('open');assert.equal(actual,runtime);assert.equal(options.prepared,prepared);return {};}});
 try{
  await turn();assert.deepEqual(calls,['start','prepare']);server.resolve();await turn();assert.ok(!calls.includes('open'));browser.resolve();assert.equal((await session).cancelled,false);assert.equal(calls.at(-1),'open');
 }finally{server.resolve();browser.resolve();await session.catch(()=>{});}
});

test('server failure closes pending browser before recovery; explicit retry prepares a fresh browser',async()=>{
 const browser=gate(),calls=[];let attempts=0;
 const session=startDesktopSession({dataDirectory:'owned',start:async()=>{if(++attempts===1)throw Error('UPGRADE_RETENTION_LIMIT');return {stop:async()=>calls.push('stop')};},prepare:async()=>{const attempt=attempts;calls.push('prepare-'+attempt);if(attempt===1)await browser.promise;return {attempt,close:async()=>calls.push('close-'+attempt)};},manage:async()=>{assert.ok(calls.includes('close-1'));calls.push('manage');return {action:'retry'};},open:async(_runtime,options)=>{assert.equal(options.prepared.attempt,2);return {};}});
 await turn();assert.ok(!calls.includes('manage'));browser.resolve();assert.equal((await session).cancelled,false);assert.deepEqual(calls,['prepare-1','close-1','manage','prepare-2']);
});

test('browser preparation failure stops even a late successful server without entering data recovery',async()=>{
 const server=gate();let stopped=0,opened=0;
 const session=startDesktopSession({dataDirectory:'owned',start:async()=>{await server.promise;return {stop:async()=>stopped++};},prepare:async()=>{throw Error('BROWSER_PREPARATION_FAILED');},open:async()=>{opened++;},manage:async()=>{throw Error('MUST_NOT_MANAGE');}});
 server.resolve();await assert.rejects(session,/BROWSER_PREPARATION_FAILED/);assert.equal(stopped,1);assert.equal(opened,0);
});

test('business window failure disposes prepared browser and runtime while preserving original error',async()=>{
 const calls=[];
 await assert.rejects(startDesktopSession({dataDirectory:'owned',start:async()=>({stop:async()=>{calls.push('stop');throw Error('STOP_FAILURE');}}),prepare:async()=>({close:async()=>{calls.push('close');throw Error('CLOSE_FAILURE');}}),open:async()=>{throw Error('OPEN_FAILURE');}}),/OPEN_FAILURE/);
 assert.deepEqual(calls,['close','stop']);
});
