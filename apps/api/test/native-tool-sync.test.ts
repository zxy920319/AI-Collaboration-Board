import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {grantDirectory} from '../src/local/files.ts';
import {randomUUID,createHash} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
import {createNativeToolCache} from '../src/local/native-tool-cache.ts';
import {createNativeToolSync} from '../src/local/native-tool-sync.ts';
import {inactivateBackup} from '../src/local/backup-state.ts';

const bytes=Buffer.from('---\nname: bounded-review\ndescription: Review exact sources\n---\nReview the original sources.\n');
async function setup(t:Parameters<typeof localFixture>[0]){
 const f=await localFixture(t),root=mkdtempSync(join(tmpdir(),'native-sync-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const p=(await f.write('POST','/projects',{name:'Native tools',key:'NATIVE',default_ticket_type:'general'})).json().data,a=(await f.write('POST','/agents',{name:'Native'})).json().data,s=(await f.write('POST',`/projects/${p.id}/sessions`,{agent_id:a.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
 const m=(await f.write('PATCH',`/projects/${p.id}/tools`,{entries:[{kind:'skill',name:'Review',version:'1.0',source:'https://example.com/skill',content_sha256:createHash('sha256').update(bytes).digest('hex'),required:true,purpose:'Review',adapters:['codex']}]},`"tools-${p.id}-v0"`)).json().data;
 return {...f,root,p,s,m,cache:createNativeToolCache(root)};
}
test('durable intent replays the original receipt, blocks other keys while running, and rechecks authorization after IO',async t=>{
 const f=await setup(t);let hits=0,release!:()=>void,authorized=true;const wait=new Promise<void>(r=>release=r);
 const engine=createNativeToolSync(f.store,f.cache,Date.now,{read:async()=>{hits++;await wait;return bytes;}}),input={project_id:f.p.id,session_id:f.s.id,manifest_revision:f.m.revision,entries:f.m.entries,authorization:'owner_once' as const},key=randomUUID(),check=()=>{if(!authorized)throw Error('TOOL_AUTHORIZATION_REVOKED');};
 const pending=engine.run(key,input,check);await new Promise(r=>setImmediate(r));
 await assert.rejects(engine.run(randomUUID(),input,check),/TOOL_SYNC_UNKNOWN/);authorized=false;release();await assert.rejects(pending,/TOOL_AUTHORIZATION_REVOKED/);
 const failed=engine.list(f.p.id,f.s.id)[0]!;assert.equal(failed.state,'failed');assert.equal(f.cache.inspect(f.p.id,f.m.entries[0]),null);assert.equal(hits,1);
 authorized=true;const next=await engine.run(randomUUID(),input,check);assert.equal(next.state,'completed');assert.equal(next.sync_result.outcomes[0].install_state,'installed');
 const before=hits;assert.deepEqual(await engine.run(next.operation_key,input,check),next);assert.equal(hits,before);
 await assert.rejects(engine.run(next.operation_key,{...input,manifest_revision:99},check),/IDEMPOTENCY_KEY_REUSED/);
});
test('response loss after publication and restart reconcile only exact original pins without another download',async t=>{
 const f=await setup(t);let hits=0;const input={project_id:f.p.id,session_id:f.s.id,manifest_revision:f.m.revision,entries:f.m.entries,authorization:'owner_once' as const};
 const engine=createNativeToolSync(f.store,f.cache,Date.now,{read:async()=>{hits++;return bytes;},afterPublish:()=>{throw Error('SIMULATED_CRASH');}});
 await assert.rejects(engine.run(randomUUID(),input,()=>{}),/TOOL_SYNC_UNKNOWN/);const original=engine.list(f.p.id,f.s.id)[0]!;assert.equal(original.state,'unknown');assert.equal(original.sync_result,null);
 const reopened=createNativeToolSync(f.store,f.cache,Date.now,{read:async()=>{throw Error('MUST_NOT_DOWNLOAD');}});
 await assert.rejects(reopened.run(randomUUID(),input,()=>{}),/TOOL_SYNC_UNKNOWN/);
 const result=reopened.reconcile(original.id,original.etag);assert.equal(result.state,'completed');assert.equal(result.sync_result.outcomes[0].observed_sha256,f.m.entries[0].content_sha256);assert.equal(hits,1);
 assert.deepEqual(reopened.reconcile(result.id,result.etag),result);
});
test('a recovered inactive intent fences the old worker before it can republish authority',async t=>{
 const f=await setup(t);let release!:()=>void;const wait=new Promise<void>(r=>release=r),input={project_id:f.p.id,session_id:f.s.id,manifest_revision:f.m.revision,entries:f.m.entries,authorization:'owner_once' as const};
 const engine=createNativeToolSync(f.store,f.cache,Date.now,{read:async()=>{await wait;return bytes;}}),work=engine.run(randomUUID(),input,()=>{});await new Promise(r=>setImmediate(r));const original=engine.list(f.p.id,f.s.id)[0]!;
 const raw=JSON.parse(String(f.store.db.prepare('SELECT record FROM native_tool_sync_intents WHERE id=?').get(original.id)!.record));raw.state='inactive';raw.version++;raw.etag=`"native-tool-sync-${raw.id}-v${raw.version}"`;
 f.store.db.prepare("UPDATE native_tool_sync_intents SET state='inactive',row_version=row_version+1,record=? WHERE id=?").run(JSON.stringify(raw),original.id);release();await assert.rejects(work,/TOOL_SYNC_ATTEMPT_CHANGED/);assert.equal(engine.get(original.id).state,'inactive');assert.equal(f.cache.inspect(f.p.id,f.m.entries[0]),null);
});
test('physical recovery retains the original native intent as inactive history and cannot reconcile it into live work',async t=>{
 const f=await setup(t),engine=createNativeToolSync(f.store,f.cache,Date.now,{read:async()=>bytes,afterPublish:()=>{throw Error('SIMULATED_CRASH');}}),input={project_id:f.p.id,session_id:f.s.id,manifest_revision:f.m.revision,entries:f.m.entries,authorization:'owner_once' as const};
 await assert.rejects(engine.run(randomUUID(),input,()=>{}));const original=engine.list(f.p.id,f.s.id)[0]!;inactivateBackup(f.store);const restored=engine.get(original.id);assert.equal(restored.state,'inactive');assert.deepEqual(restored.entries,original.entries);assert.throws(()=>engine.reconcile(restored.id,restored.etag),/IMPORTED_THREAD_READ_ONLY/);
});
test('owner native sync API verifies a locally granted file, preserves its receipt, and refuses a file outside the session grant',async t=>{
 const root=mkdtempSync(join(tmpdir(),'native-api-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const workspace=join(root,'workspace');mkdirSync(workspace);writeFileSync(join(workspace,'SKILL.md'),bytes);writeFileSync(join(root,'outside.md'),bytes);
 const f=await localFixture(t,Date.now,undefined,{native:{binary:join(root,'unused.exe'),dataDirectory:join(root,'data')}}),grant=grantDirectory(f.store,workspace),p=(await f.write('POST','/projects',{name:'Native API',key:'NAPI',default_ticket_type:'general'})).json().data,a=(await f.write('POST','/agents',{name:'Native'})).json().data,s=(await f.write('POST',`/projects/${p.id}/sessions`,{agent_id:a.id,provider:'codex',binding_mode:'managed',directory_grant_id:grant})).json().data;
 const path=`/projects/${p.id}/tools`,body={kind:'skill',name:'Review',version:'1.0',source:pathToFileURL(join(workspace,'SKILL.md')).href,content_sha256:createHash('sha256').update(bytes).digest('hex'),required:true,purpose:'Review',adapters:['codex']};
 const m=(await f.write('PATCH',path,{entries:[body]},`"tools-${p.id}-v0"`)).json().data,key=randomUUID(),input={session_id:s.id,manifest_revision:m.revision,entry_ids:[m.entries[0].id],authorization:'owner_once'};
 const result=await f.write('POST',path+'/sync',input,undefined,key);assert.equal(result.statusCode,200,result.body);assert.equal(result.json().data.outcomes[0].install_state,'installed',result.body);const id=result.json().data.id;
 const original=await f.read('/tool-sync-intents/'+id);assert.equal(original.statusCode,200,original.body);assert.equal(original.json().data.state,'completed');assert.deepEqual((await f.write('POST',path+'/sync',input,undefined,key)).json().data,result.json().data);
 const history=await f.read(`/projects/${p.id}/tool-sync-intents?limit=100`);assert.equal(history.statusCode,200,history.body);assert.equal(history.json().data[0].operation_key,key);
 const outside=(await f.write('PATCH',path,{entries:[{...body,id:m.entries[0].id,source:pathToFileURL(join(root,'outside.md')).href}]},m.etag)).json().data;
 const denied=await f.write('POST',path+'/sync',{...input,manifest_revision:outside.revision});assert.equal(denied.statusCode,409,denied.body);assert.equal(denied.json().error.code,'DIRECTORY_DENIED');
 assert.equal((await f.read(path+'/readiness?session_id='+s.id)).json().data.required_ready,false);
});
