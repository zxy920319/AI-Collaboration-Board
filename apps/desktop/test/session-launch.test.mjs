import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as native from '../session-launch.mjs';
const id='019b0000-0000-7000-8000-000000000001';
test('exact native resume uses structured original cwd and never creates a second writer',async t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-session-'));t.after(()=>rmSync(root,{recursive:true,force:true}));let count=0,args;
 const launcher=native.createSessionLauncher({detect:()=>({binary:'C:\\Codex\\codex.exe'}),lookup:()=>({available:true}),inspect:async(binary,known)=>({active:false,knownAlive:!!known}),launch:async input=>{count++;args=input;return {pid:123};}});
 assert.equal((await launcher({sessionId:id,cwd:root})).opened,true);assert.equal(args.sessionId,id);assert.equal(args.cwd,root);assert.equal(count,1);
 const second=await launcher({sessionId:id,cwd:root});assert.equal(second.reason,'SESSION_ALREADY_OPEN');assert.equal(count,1);
 await assert.rejects(launcher({sessionId:id+' & calc',cwd:root}),/INVALID_SESSION_ID/);
});
test('native restore failures remain distinct and never fall back to last session',async()=>{
 for(const [options,reason]of [[{detect:()=>({binary:null})},'CODEX_NOT_FOUND'],[{lookup:()=>({available:false,reason:'SESSION_RECORD_MISSING'})},'SESSION_RECORD_MISSING'],[{inspect:async()=>({active:true})},'SESSION_ACTIVITY_UNCERTAIN']]){
  const launcher=native.createSessionLauncher({detect:()=>({binary:'known'}),lookup:()=>({available:true}),inspect:async()=>({active:false}),launch:async()=>{throw Error('MUST_NOT_LAUNCH');},...options});const r=await launcher({sessionId:id,cwd:process.cwd()});assert.equal(r.reason,reason);
 }
 const launcher=native.createSessionLauncher({detect:()=>({binary:'known'}),lookup:()=>({available:true})});assert.equal((await launcher({sessionId:id,cwd:join(tmpdir(),'missing-'+id)})).reason,'WORKING_DIRECTORY_MISSING');
});

test('native lookup reads only the exact thread row and keeps missing records explicit',async t=>{
 const {DatabaseSync}=await import('node:sqlite');const {mkdirSync}=await import('node:fs');
 const root=mkdtempSync(join(tmpdir(),'witchup-native-lookup-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const file=join(root,'owned.jsonl');writeFileSync(file,'not parsed or imported');
 const db=new DatabaseSync(join(root,'state_5.sqlite'));db.exec('CREATE TABLE threads(id TEXT PRIMARY KEY,rollout_path TEXT)');db.prepare('INSERT INTO threads VALUES(?,?)').run(id,file);db.close();
 assert.deepEqual(native.lookupNativeSession(id,{codexHome:root}),{available:true});assert.equal(native.lookupNativeSession('019b0000-0000-7000-8000-000000000002',{codexHome:root}).reason,'SESSION_RECORD_MISSING');
});

test('revoked owner during metadata inspection never launches a terminal',async()=>{
 let calls=0;const launcher=native.createSessionLauncher({detect:()=>({binary:'known'}),lookup:()=>({available:true}),inspect:async()=>({active:false}),launch:async()=>{calls++;}});
 await assert.rejects(launcher({sessionId:id,cwd:process.cwd(),check:async()=>{throw Error('DRAFT_SESSION_EXPIRED');}}),/DRAFT_SESSION_EXPIRED/);assert.equal(calls,0);
});

test('native writer probe checks only the exact session lock and ignores unrelated writers',{skip:process.platform!=='win32'},async t=>{
 const {mkdirSync}=await import('node:fs');const {acquireNativeFileLease}=await import('../../../packages/native-runtime/lease.mjs');const root=mkdtempSync(join(tmpdir(),'witchup-exact-writer-')),locks=join(root,'thread-writer-locks');mkdirSync(locks);writeFileSync(join(locks,id+'.lock'),'');writeFileSync(join(locks,'other.lock'),'');let held;
 t.after(async()=>{await held?.close();assert.ok(root.startsWith(join(tmpdir(),'witchup-exact-writer-')));rmSync(root,{recursive:true,force:true});});
 const probe=()=>native.inspectSessionWriter({sessionId:id,codexHome:root,binary:'owned-codex.exe'});assert.equal((await probe()).active,false);held=await acquireNativeFileLease(locks,'other.lock','BUSY');assert.equal((await probe()).active,false);await held.close();held=await acquireNativeFileLease(locks,id+'.lock','BUSY');assert.equal((await probe()).active,true);await held.close();held=null;assert.equal((await probe()).active,false);
});
