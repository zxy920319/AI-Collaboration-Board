import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ensureService} from '../../../packages/native-runtime/service.mjs';
test('service discovery auto-starts once but respects an explicit user exit',async t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-service-'));t.after(()=>rmSync(root,{recursive:true,force:true}));let running=false,starts=0;const resolveBridge=()=>{if(!running)throw Error('BRIDGE_NOT_RUNNING');return new URL('http://127.0.0.1:3210');};const launch=()=>{starts++;running=true;};
 assert.equal((await ensureService({dataDirectory:root,resolveBridge,launch})).port,'3210');assert.equal(starts,1);await ensureService({dataDirectory:root,resolveBridge,launch});assert.equal(starts,1);
 running=false;writeFileSync(join(root,'.witchup-explicit-exit'),'User quit');await assert.rejects(ensureService({dataDirectory:root,resolveBridge,launch}),/SERVICE_EXPLICITLY_STOPPED/);assert.equal(starts,1);
});
