import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {startRuntime} from '../runtime.mjs';

test('data runtime lease blocks a second workbench and releases after abrupt server exit', {skip:process.platform!=='win32'},async t=>{
 const root=await mkdtemp(join(tmpdir(),'acb-runtime-lease-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const entry=join(root,'server.mjs');
 await writeFile(entry,`process.stdin.once('data',()=>console.log(JSON.stringify({host:'127.0.0.1',port:3210,locale:'en',owner_id:'test'})));process.stdin.on('end',()=>process.exit(0));process.stdin.resume();`);
 let runtime=await startRuntime({dataDirectory:root,serverEntry:entry});
 try{
  await assert.rejects(startRuntime({dataDirectory:root,serverEntry:entry}),/LOCAL_WORKBENCH_BUSY/);
  const exited=once(runtime.child,'exit');runtime.child.kill();await exited;await runtime.stop();
  runtime=await startRuntime({dataDirectory:root,serverEntry:entry});
 }finally{await runtime.stop();}
});
