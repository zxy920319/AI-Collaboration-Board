import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {createServer} from 'node:http';
import {once,EventEmitter} from 'node:events';
import * as native from '../runtime.mjs';

test('prepared browser denies every request before activation and cannot attach to another data directory',{skip:process.platform!=='win32'},async()=>{
 assert.equal(typeof native.prepareWorkbench,'function');
 const root=await mkdtemp(join(tmpdir(),'acb-browser-preparation-'));let prepared;let hits=0;
 const server=createServer((_req,res)=>{hits++;res.end('must remain blocked');});server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const profileDirectory=join(root,'profile');prepared=await native.prepareWorkbench({dataDirectory:join(root,'data'),profileDirectory,headless:true});
  const page=prepared.context.pages()[0]??await prepared.context.newPage();
  await assert.rejects(page.goto('http://127.0.0.1:'+server.address().port+'/private'));assert.equal(hits,0);
  const runtime={child:Object.assign(new EventEmitter(),{exitCode:null,signalCode:null})};
  await assert.rejects(native.openWorkbench(runtime,{dataDirectory:join(root,'different'),profileDirectory,prepared}),/INVALID_PREPARED_WORKBENCH/);
  assert.equal(prepared.context.pages().length,0);
 }finally{await prepared?.close();await new Promise(resolve=>server.close(resolve));assert.equal(dirname(resolve(root)),resolve(tmpdir()));await rm(root,{recursive:true,force:true});}
});

test('prepared context pairs only after a real runtime is ready and closes if that runtime has died',{skip:process.platform!=='win32'},async()=>{
 assert.equal(typeof native.prepareWorkbench,'function');
 const root=await mkdtemp(join(tmpdir(),'acb-browser-ready-'));let prepared,runtime;
 try{
  const dataDirectory=join(root,'data'),profileDirectory=join(root,'profile');
  prepared=await native.prepareWorkbench({dataDirectory,profileDirectory,headless:true});runtime=await native.startRuntime({dataDirectory});
  const workbench=await native.openWorkbench(runtime,{dataDirectory,profileDirectory,prepared});
  await workbench.page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().waitFor();
  await assert.rejects(native.openWorkbench(runtime,{dataDirectory,profileDirectory,prepared}),/INVALID_PREPARED_WORKBENCH/);
  await prepared.close();await runtime.stop();runtime=undefined;
  prepared=await native.prepareWorkbench({dataDirectory,profileDirectory,headless:true});
  const dead={child:Object.assign(new EventEmitter(),{exitCode:1,signalCode:null})};
  await assert.rejects(native.openWorkbench(dead,{dataDirectory,profileDirectory,prepared}),/LOCAL_STARTUP_FAILED/);assert.equal(prepared.context.pages().length,0);
 }finally{await prepared?.close();await runtime?.stop();assert.equal(dirname(resolve(root)),resolve(tmpdir()));await rm(root,{recursive:true,force:true});}
});
