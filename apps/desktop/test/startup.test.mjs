import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {startRuntime} from '../runtime.mjs';
test('real desktop startup waits for authenticated child progress beyond its idle timeout and preserves a public failure reason',async t=>{
 const root=await mkdtemp(join(tmpdir(),'acb-owned-startup-progress-'));t.after(async()=>{assert.equal(dirname(resolve(root)),resolve(tmpdir()));await rm(root,{recursive:true,force:true});});const server=join(root,'owned-server.mjs');await writeFile(server,"process.stdin.once('data',()=>{process.send({channel:'acb-startup',phase:'upgrade'});setTimeout(()=>{console.log(JSON.stringify({event:'listening',host:'127.0.0.1',port:3210,owner_id:'owned',locale:'zh-CN'}));},16000);});process.stdin.once('end',()=>{process.disconnect?.();process.exit(0);});process.stdin.resume();");const runtime=await startRuntime({dataDirectory:root,serverEntry:server});await runtime.stop();
 await writeFile(server,"process.stdin.once('data',()=>{console.error('Local application startup failed: TOKEN_PEPPER_MISSING.');process.exit(1);});process.stdin.resume();");await assert.rejects(startRuntime({dataDirectory:root,serverEntry:server}),/TOKEN_PEPPER_MISSING/);
});
