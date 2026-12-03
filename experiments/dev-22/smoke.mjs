import '../prepare-scratch.mjs';
// Real compiled-server probe. No secret is printed or placed in command arguments.
import { spawn } from 'node:child_process';
import { randomBytes,randomUUID } from 'node:crypto';
import { mkdtemp,mkdir,rm,writeFile } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const root=resolve(import.meta.dirname,'../..');
const testRoot=join(root,'tmp');await mkdir(testRoot,{recursive:true});
const directory=await mkdtemp(join(testRoot,'local-runtime-'));
const results=[];let running;
function check(name,condition,observed) {results.push({scenario:name,status:condition?'pass':'fail',observed});assert.ok(condition,name);}
async function start() {
  const pairing=randomBytes(32).toString('hex');
  const env={...process.env,ACB_DATA_DIR:directory,PORT:'0',HOST:'127.0.0.1'};delete env.DATABASE_URL;
  const child=spawn(process.execPath,[join(root,'apps/api/dist/server.js')],{env,stdio:['pipe','pipe','pipe'],windowsHide:true});
  running=child;let errors='';child.stderr.on('data',data=>{errors+=data;});
  const exit=once(child,'exit');const lines=createInterface({input:child.stdout});
  const first=once(lines,'line');child.stdin.write(JSON.stringify({pairing_code:pairing})+'\n');
  const timeout=new Promise((_,reject)=>{const timer=setTimeout(()=>reject(new Error('startup timed out')),15000);timer.unref();});
  const received=await Promise.race([first,exit.then(()=>{throw new Error('server exited before listening: '+errors);}),timeout]);
  const info=JSON.parse(received[0]);
  check('native startup metadata contains no pairing secret',info.event==='listening'&&!received[0].includes(pairing),{host:info.host,port:info.port});
  const origin=`http://127.0.0.1:${info.port}`;
  return {child,origin,pairing,exit,errors:()=>errors};
}
async function stop(runtime) {
  runtime.child.stdin.end();
  const timeout=new Promise((_,reject)=>{const timer=setTimeout(()=>reject(new Error('shutdown timed out')),10000);timer.unref();});
  const [code]=await Promise.race([runtime.exit,timeout]);
  check('native pipe closure cleanly shuts down',code===0,{exitCode:code});running=undefined;
}
try {
  let runtime=await start();
  check('unauthenticated native business read refused',(await fetch(runtime.origin+'/api/v1/projects')).status===401,'401');
  const nonce=await fetch(runtime.origin+'/api/v1/auth/csrf');const nonceBody=await nonce.json();
  const preCookie=nonce.headers.getSetCookie()[0].split(';')[0];
  const auth=await fetch(runtime.origin+'/api/v1/local/bootstrap',{method:'POST',headers:{Origin:runtime.origin,Cookie:preCookie,'X-CSRF-Token':nonceBody.data.csrf_token,'Content-Type':'application/json'},body:JSON.stringify({pairing_code:runtime.pairing,locale:'en'})});
  check('native owner pairing',auth.status===201,'201');
  const authBody=await auth.json();const owner=authBody.data.owner_id;
  const ownerCookie=auth.headers.getSetCookie().find(c=>c.startsWith('session=')).split(';')[0];
  const payload={name:'Persistent native smoke project',key:'SMOKE',default_ticket_type:'general'};
  const idempotency=randomUUID();
  const create=()=>fetch(runtime.origin+'/api/v1/projects',{method:'POST',headers:{Origin:runtime.origin,Cookie:ownerCookie,'X-CSRF-Token':authBody.data.csrf_token,'Content-Type':'application/json','Idempotency-Key':idempotency},body:JSON.stringify(payload)});
  const created=await create();const project=await created.json();check('real native project creation',created.status===201,{projectId:project.data?.id});
  await stop(runtime);runtime=await start();
  const current=await fetch(runtime.origin+'/api/v1/local/app',{headers:{Cookie:ownerCookie}});const body=await current.json();
  check('owner session persisted across real process restart',current.status===200&&body.data.storage==='sqlite',{status:current.status});
  const persisted=await fetch(runtime.origin+'/api/v1/projects/'+project.data.id,{headers:{Cookie:ownerCookie}});const saved=await persisted.json();
  check('project persisted across real process restart',saved.data?.name===payload.name,{status:persisted.status,projectId:saved.data?.id});
  const replay=await create();const replayBody=await replay.json();check('durable idempotency across process restart',replayBody.data?.id===project.data.id&&replayBody.meta.replayed===true,{status:replay.status,replayed:replayBody.meta?.replayed,ownerId:owner});
  await stop(runtime);
} finally {
  if(running&&running.exitCode===null&&running.signalCode===null) {const exited=once(running,'exit');running.kill();await exited.catch(()=>{});}
  assert.ok(directory.startsWith(join(testRoot,'local-runtime-')));
  await rm(directory,{recursive:true,force:true});
  await mkdir(join(import.meta.dirname,'evidence'),{recursive:true});
  await writeFile(join(import.meta.dirname,'evidence/runtime.json'),JSON.stringify({date:'2026-12-01',results},null,2));
  console.log(JSON.stringify(results,null,2));
}
