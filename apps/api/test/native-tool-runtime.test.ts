import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
import {createNativeToolCache} from '../src/local/native-tool-cache.ts';
import {createNativeToolSync} from '../src/local/native-tool-sync.ts';
import {createNativeToolRuntime} from '../src/local/native-tool-runtime.ts';
import {nativeWriteFixture} from './native-write-fixture.ts';
import {pathToFileURL} from 'node:url';
const bytes=Buffer.from('---\nname: bounded-runtime\ndescription: Check pinned runtime\n---\nPRIVATE_TEST_TOKEN\n');
test('only completed current pins enter a selected root; old thread history is preserved and stale/tampered runtime cannot send',async t=>{
 const f=await localFixture(t),root=mkdtempSync(join(tmpdir(),'tool-runtime-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const p=(await f.write('POST','/projects',{name:'Runtime',key:'RUN',default_ticket_type:'general'})).json().data,a=(await f.write('POST','/agents',{name:'Native'})).json().data,s=(await f.write('POST',`/projects/${p.id}/sessions`,{agent_id:a.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
 const path=`/projects/${p.id}/tools`,m=(await f.write('PATCH',path,{entries:[{kind:'skill',name:'Runtime',version:'1.0',source:'https://example.com/skill',content_sha256:createHash('sha256').update(bytes).digest('hex'),required:true,purpose:'Runtime',adapters:['codex']}]},`"tools-${p.id}-v0"`)).json().data;
 const cache=createNativeToolCache(root),sync=createNativeToolSync(f.store,cache,Date.now,{read:async()=>bytes}),runtime=createNativeToolRuntime(f.store,cache,sync);
 const initial=runtime.prepare(s,null);assert.deepEqual(initial.pins,[]);runtime.bound(s,'thread-original','connection-1',initial,true);
 assert.deepEqual(initial.config.mcp_servers,{},'each thread receives an explicit complete MCP selection');
 await sync.run(randomUUID(),{project_id:p.id,session_id:s.id,manifest_revision:m.revision,entries:m.entries,authorization:'owner_once'},()=>{});
 assert.throws(()=>runtime.assert({...s,thread_id:'thread-original'},'connection-1'),/TOOL_CONTEXT_CHANGED/);
 const refreshed=runtime.prepare(s,'thread-original');assert.match(readFileSync(join(refreshed.root,'skills','bounded-runtime','SKILL.md'),'utf8'),/PRIVATE_TEST_TOKEN/);runtime.bound(s,'thread-original','connection-1',refreshed,false);runtime.assert({...s,thread_id:'thread-original'},'connection-1');
 writeFileSync(join(refreshed.root,'skills','bounded-runtime','SKILL.md'),'tampered');assert.throws(()=>runtime.assert({...s,thread_id:'thread-original'},'connection-1'),/TOOL_RUNTIME_CHANGED/);
 assert.equal(runtime.current({...s,thread_id:'thread-original'}),false);
 const legacy={...s,id:randomUUID()};assert.throws(()=>runtime.prepare(legacy,'legacy-thread'),/TOOL_THREAD_REBIND_REQUIRED/);
 assert.equal(f.store.db.prepare('SELECT thread_id FROM native_tool_thread_roots WHERE session_id=?').get(s.id)!.thread_id,'thread-original');
});
test('native binding selects a private readonly root and refreshes the same idle thread; a busy thread is never unloaded',async t=>{
 const f=await nativeWriteFixture(t),g=(await f.write('POST','/local/directories/pick',{purpose:'project',access:'read_write'})).json().data,bind={thread_id:null,directory_grant_id:g.id,mode:'managed',single_writer_confirmed:true};
 const first=await f.write('PATCH','/sessions/'+f.s.id+'/binding',bind,f.s.etag);assert.equal(first.statusCode,200,first.body);const session=first.json().data;assert.ok(f.calls[0].params.selectedCapabilityRoots?.[0]?.location?.path);
 const source=join(f.workspaceRoot,'SKILL.md');writeFileSync(source,bytes);const path='/projects/'+f.p.id+'/tools',m=(await f.write('PATCH',path,{entries:[{kind:'skill',name:'Runtime',version:'1.0',source:pathToFileURL(source).href,content_sha256:createHash('sha256').update(bytes).digest('hex'),required:true,purpose:'Runtime',adapters:['codex']}]},`"tools-${f.p.id}-v0"`)).json().data;
 const permission=(await f.write('POST',path+'/sync-grants',{manifest_revision:m.revision,entry_ids:[m.entries[0].id]})).json().data;
 assert.equal((await f.write('POST',path+'/sync',{session_id:session.id,manifest_revision:m.revision,entry_ids:[m.entries[0].id],authorization:'existing_project_grant'})).statusCode,200);
 let busy=true;const original=f.transport.call;f.transport.call=async(method:string,params:any)=>{if(method==='thread/read'){f.calls.push({method,params});return {thread:{id:session.thread_id,status:busy?{type:'active',activeFlags:[]}:{type:'idle'}}};}if(method==='thread/unsubscribe'){f.calls.push({method,params});f.hooks.onNotification({method:'thread/closed',params:{threadId:params.threadId}});return {status:'unsubscribed'};}return original(method,params);};
 const denied=await f.write('PATCH','/sessions/'+session.id+'/binding',{...bind,thread_id:session.thread_id},session.etag);assert.equal(denied.json().error.code,'PROVIDER_BUSY',denied.body);assert.equal(f.calls.filter(c=>c.method==='thread/unsubscribe').length,0);
 busy=false;const current=(await f.read('/sessions/'+session.id)).json().data,refreshed=await f.write('PATCH','/sessions/'+session.id+'/binding',{...bind,thread_id:session.thread_id},current.etag);assert.equal(refreshed.statusCode,200,refreshed.body);assert.equal(refreshed.json().data.thread_id,session.thread_id);assert.equal(f.calls.filter(c=>c.method==='thread/start').length,1);assert.equal(f.calls.filter(c=>c.method==='thread/unsubscribe').length,1);assert.equal((await f.read(path+'/readiness?session_id='+session.id)).json().data.source,'native_observed');
 await f.write('POST','/tool-sync-grants/'+permission.id+'/revoke',{reason:'Revoke exact pins'},permission.etag);assert.equal((await f.read(path+'/readiness?session_id='+session.id)).json().data.required_ready,false);
 const afterRevoke=(await f.read('/sessions/'+session.id)).json().data,empty=await f.write('PATCH','/sessions/'+session.id+'/binding',{...bind,thread_id:session.thread_id},afterRevoke.etag);assert.equal(empty.statusCode,200,empty.body);assert.equal((await f.read(path+'/readiness?session_id='+session.id)).json().data.required_ready,false,'an empty refresh must not revive the old native report');
});
test('manifest changes during asynchronous policy proof are fenced before native binding dispatch',async t=>{
 const f=await nativeWriteFixture(t);
 let release!:()=>void,arrived!:()=>void;const gate=new Promise<void>(r=>release=r),entered=new Promise<void>(r=>arrived=r);
 // The existing fixture exposes the owned broker hook; wrap start's transport
 // preparation through the native options seam in an independent fixture below.
 const base=await localFixture(t,Date.now,undefined,{native:{binary:process.execPath,dataDirectory:f.workspaceRoot,createBroker:()=>({home:f.workspaceRoot,version:'0.172.0',connected:true,start:async()=>f.transport,workspacePolicy:async()=>{arrived();await gate;return {profileId:'fixture',config:{}};},hasScope:()=>true,authState:async()=>'authenticated',close:async()=>{}} as any)}});
 const p=(await base.write('POST','/projects',{name:'Race',key:'RACE',default_ticket_type:'general'})).json().data,a=(await base.write('POST','/agents',{name:'Race agent'})).json().data,s=(await base.write('POST',`/projects/${p.id}/sessions`,{agent_id:a.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
 const {grantDirectory}=await import('../src/local/files.ts'),grant=grantDirectory(base.store,f.workspaceRoot),work=base.write('PATCH',`/sessions/${s.id}/binding`,{thread_id:null,directory_grant_id:grant,mode:'managed',single_writer_confirmed:true},s.etag);await entered;
 await base.write('PATCH',`/projects/${p.id}/tools`,{entries:[{kind:'skill',name:'New requirement',version:'1.0',source:'https://example.com/skill',content_sha256:'a'.repeat(64),required:true,purpose:'Race',adapters:['codex']}]},`"tools-${p.id}-v0"`);release();const result=await work;assert.equal(result.json().error?.code,'TOOL_CONTEXT_CHANGED',result.body);assert.equal(f.calls.length,0);
});
test('OAuth remains independently required and an optional unauthenticated MCP never becomes a global blocker',async t=>{
 const f=await nativeWriteFixture(t),g=(await f.write('POST','/local/directories/pick',{purpose:'project',access:'read_write'})).json().data,source=join(f.workspaceRoot,'oauth.json'),content=JSON.stringify({name:'needs-oauth',transport:'http',url:'https://example.com/mcp',auth:'oauth'});writeFileSync(source,content);
 const s=(await f.write('POST',`/projects/${f.p.id}/sessions`,{agent_id:f.a.id,provider:'codex',binding_mode:'managed',directory_grant_id:g.id})).json().data;
 const path=`/projects/${f.p.id}/tools`,m=(await f.write('PATCH',path,{entries:[{kind:'mcp',name:'Separate login',version:'1.0',source:pathToFileURL(source).href,content_sha256:createHash('sha256').update(content).digest('hex'),required:false,purpose:'Separate authorization',adapters:['codex']}]},`"tools-${f.p.id}-v0"`)).json().data;
 assert.equal((await f.write('POST',path+'/sync',{session_id:s.id,manifest_revision:m.revision,entry_ids:[m.entries[0].id],authorization:'owner_once'})).statusCode,200);
 const bound=await f.write('PATCH',`/sessions/${s.id}/binding`,{thread_id:null,directory_grant_id:g.id,mode:'managed',single_writer_confirmed:true},s.etag);assert.equal(bound.statusCode,200,bound.body);assert.deepEqual(f.calls.find(c=>c.method==='thread/start').params.config.mcp_servers,{});
 const check=(await f.read(path+'/readiness?session_id='+s.id)).json().data;assert.equal(check.items[0].state,'auth_required');assert.equal(check.items[0].auth_state,'missing');assert.equal(check.required_ready,true);assert.equal(check.source,'native_observed');
});

test('a session-scoped Windows OAuth credential enables its native MCP, revocation invalidates observed readiness',{skip:process.platform!=='win32'},async t=>{
 const f=await nativeWriteFixture(t);
 const {SecretVault}=await import('../src/local/secrets.ts');
 const {mcpCredentialScope,saveMcpCredential}=await import('../src/local/mcp-credential.ts');
 const g=(await f.write('POST','/local/directories/pick',{purpose:'project',access:'read_write'})).json().data;
 const resource='https://example.com/mcp',file=join(f.workspaceRoot,'protected.json');
 const bytes=JSON.stringify({name:'protected',url:resource,transport:'http',auth:'oauth'});
 writeFileSync(file,bytes);
 const path='/projects/'+f.p.id+'/tools',hash=createHash('sha256').update(bytes).digest('hex');
 const manifest=(await f.write('PATCH',path,{entries:[{kind:'mcp',name:'Protected',version:'1',source:pathToFileURL(file).href,content_sha256:hash,required:true,purpose:'Local test',adapters:['codex']}]},'"tools-'+f.p.id+'-v0"')).json().data;
 const entry=manifest.entries[0].id;
 const session=(await f.write('POST','/projects/'+f.p.id+'/sessions',{agent_id:f.a.id,provider:'codex',binding_mode:'managed',directory_grant_id:g.id})).json().data;
 assert.equal((await f.write('POST',path+'/sync',{session_id:session.id,manifest_revision:manifest.revision,entry_ids:[entry],authorization:'owner_once'})).statusCode,200);
 const vault=new SecretVault(f.workspaceRoot),scope=mcpCredentialScope(f.p.id,session.id,manifest.revision,entry,hash,resource);
 saveMcpCredential(vault,scope,{access_token:'local-fixture',token_type:'Bearer',expires_in:300});
 const call=f.transport.call;let endpoint='';
 f.transport.call=async(method:string,params:any)=>{
   if(method==='thread/start')endpoint=params.config.mcp_servers.acb_protected.url;
   if(method==='mcpServerStatus/list')return {data:[{name:'acb_protected',httpOrigin:new URL(endpoint).origin,runtimeStatus:'connected',toolsError:null,authStatus:'unsupported'}]};
   return call(method,params);
 };
 const bound=await f.write('PATCH','/sessions/'+session.id+'/binding',{thread_id:null,directory_grant_id:g.id,mode:'managed',single_writer_confirmed:true},session.etag);
 assert.equal(bound.statusCode,200,bound.body);assert.equal(new URL(endpoint).hostname,'127.0.0.1');
 const readiness=async()=>(await f.read(path+'/readiness?session_id='+session.id)).json().data;
 assert.equal((await readiness()).required_ready,true);
 vault.set('mcp-'+scope,'{}');
 const after=await readiness();assert.equal(after.required_ready,false);assert.equal(after.items[0].state,'auth_required');
 assert.ok(!JSON.stringify(f.calls).includes('local-fixture'));
});
