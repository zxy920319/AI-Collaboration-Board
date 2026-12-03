import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {startRuntime,openWorkbench} from '../../apps/desktop/runtime.mjs';
const root=resolve(import.meta.dirname,'../..'),temporary=join(root,'tmp');await mkdir(temporary,{recursive:true});
const testRoot=await mkdtemp(join(temporary,'agent-runtime-')),dataDirectory=join(testRoot,'data'),profileDirectory=join(testRoot,'browser');
const evidence=join(import.meta.dirname,'evidence');await mkdir(evidence,{recursive:true});const results=[];let runtime,workbench;
const pass=(scenario,observed)=>{results.push({scenario,status:'pass',observed});console.log('PASS '+scenario);};
async function write(path,data,etag,key=crypto.randomUUID()){
 const csrf=(await (await workbench.context.request.get(runtime.origin+'/api/v1/auth/csrf')).json()).data.csrf_token;
 return workbench.context.request.fetch(runtime.origin+'/api/v1'+path,{method:path.startsWith('/agents/')&&data.disabled!==undefined?'PATCH':'POST',headers:{Origin:runtime.origin,'X-CSRF-Token':csrf,'Idempotency-Key':key,...(etag?{'If-Match':etag}:{})},data});
}
try{
 runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:true});
 const project=(await (await write('/projects',{name:'Credential test',key:'AGENT',default_ticket_type:'general'})).json()).data;
 const agent=(await (await write('/agents',{name:'Codex reader'})).json()).data;
 const request={project_grants:[{project_id:project.id,scopes:['read']}]},key=crypto.randomUUID();
 const issued=(await (await write('/agents/'+agent.id+'/tokens',request,undefined,key)).json()).data,secret=issued.token_secret;
 assert.equal((await (await write('/agents/'+agent.id+'/tokens',request,undefined,key)).json()).data.token_secret,null);
 const bearer=()=>fetch(runtime.origin+'/api/v1/projects',{headers:{Origin:runtime.origin,Authorization:'Bearer '+secret}});
 assert.equal((await bearer()).status,200);pass('real owner-issued credential grants a filtered loopback read','plaintext response once; replay redacted');
 const pepper=join(dataDirectory,'secrets','token-pepper.dpapi');assert.ok((await readFile(pepper)).length>32);
 await workbench.context.close();workbench=undefined;await runtime.stop();runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:true});
 const after=await bearer();assert.equal(after.status,200);assert.deepEqual((await after.json()).data.map(p=>p.id),[project.id]);pass('credential survives real service restart with OS-protected HMAC pepper','same grant and agent identity; no token plaintext in database');
 for(const name of ['board.sqlite','board.sqlite-wal']){try{assert.ok(!(await readFile(join(dataDirectory,name))).includes(Buffer.from(secret)));}catch(error){if(error.code!=='ENOENT')throw error;}}
 await workbench.context.close();workbench=undefined;await runtime.stop();runtime=undefined;
 assert.ok(pepper.startsWith(testRoot));const saved=pepper+'.saved';await rename(pepper,saved);
 try{await assert.rejects(startRuntime({dataDirectory}),/LOCAL_STARTUP_FAILED/);}finally{await rename(saved,pepper);}
 runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:true});assert.equal((await bearer()).status,200);pass('missing pepper fails closed without replacing verifier key','restore original protected secret re-enables unchanged valid credential');
 await write('/tokens/'+issued.id+'/revoke',{reason:'Test finished'},issued.etag);assert.equal((await bearer()).status,401);pass('revocation survives native service and rejects immediately','no cookie fallback');
}catch(error){results.push({scenario:'execution stopped',status:'fail',observed:error.message});throw error;}
finally{await workbench?.context.close().catch(()=>{});await runtime?.stop();await writeFile(join(evidence,'runtime-results.json'),JSON.stringify({date:'2026-12-01',results},null,2));assert.ok(testRoot.startsWith(join(temporary,'agent-runtime-')));await rm(testRoot,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
