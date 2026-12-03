import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createNativeCodexBroker,codexExecutable} from '../../apps/api/dist/local/codex/broker.js';
import {acquireCodexLease} from '../../apps/api/dist/local/codex/lease.js';
const prefix=join(resolve('tmp'),'codex-scope-gate-'),root=await mkdtemp(prefix),dataDirectory=join(root,'data'),workspace=join(root,'workspace'),calls=[],results=[];
await mkdir(workspace);let broker;
try{
 broker=createNativeCodexBroker({binary:codexExecutable(dataDirectory),dataDirectory,onRequest:()=>{throw Error('UNEXPECTED_PROVIDER_REQUEST');},onNotification:()=>{},onDisconnect:()=>{}});
 const transport=await broker.start(),nativeCall=transport.call.bind(transport);transport.call=async(method,params)=>{calls.push(method);return nativeCall(method,params);};
 assert.equal(await broker.authState(),'auth_required');
 const policy=await broker.workspacePolicy(workspace,'read_write');assert.equal(policy.config.permissions[policy.profileId].filesystem[':root'],'deny');
 assert.equal(broker.hasScope(workspace,'read_write'),true);assert.equal(calls.filter(m=>m==='command/exec').length,12);
 assert.ok(!calls.some(m=>/^(thread\/|turn\/|windowsSandbox\/setupStart)/.test(m)));
 results.push({scenario:'Actual pinned native MXC broker verifies inside/control reads and outside/junction refusal before any thread or model turn',status:'pass',observed:{provider_auth:'auth_required',calls,scope_verified:true,setup_invoked:false}});
 await assert.rejects(acquireCodexLease(broker.home),/THREAD_WRITER_CONFLICT/);
 results.push({scenario:'Verified provider retains the actual exclusive native lease until shutdown',status:'pass'});
}finally{
 await broker?.close();assert.ok(resolve(root).startsWith(prefix));await rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:100});
 await writeFile(join(import.meta.dirname,'evidence','scope-policy-results.json'),JSON.stringify({date:'2026-12-03',version:'0.172.0',provider_model_invoked:false,results},null,2));
}
console.log(JSON.stringify(results,null,2));
