import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {openStore} from '../src/local/store.ts';
import {buildLocalApp} from '../src/local/app.ts';
import {nativeWriteFixture} from './native-write-fixture.ts';

async function fixture(t:any,fileBacked=false){
 const f=await nativeWriteFixture(t,fileBacked);
 const grant=(await f.write('POST','/local/directories/pick',{purpose:'project',access:'read'})).json().data;
 const bound=await f.write('PATCH','/sessions/'+f.s.id+'/binding',{thread_id:null,directory_grant_id:grant.id,mode:'managed',single_writer_confirmed:true},f.s.etag);
 assert.equal(bound.statusCode,200,bound.body);
 const session=bound.json().data,path='/sessions/'+session.id+'/history/sync',body={expected_thread_id:session.thread_id};
 let historyCalls=0,load:()=>Promise<any>=async()=>({data:[{turnId:'historical-turn',item:{type:'agentMessage',id:'historical-message',text:'Original history'}}],nextCursor:null});
 const original=f.transport.call;
 f.transport.call=async(method:string,params:any)=>{
  if(method!=='thread/items/list')return original(method,params);
  assert.equal(params.threadId,session.thread_id);historyCalls++;return load();
 };
 return {...f,grant,session,path,body,get historyCalls(){return historyCalls;},setLoad:(value:()=>Promise<any>)=>{load=value;},sync:(key=randomUUID(),input=body)=>f.write('POST',path,input,undefined,key)};
}

function joinedReceiptLookup(f:any){
 let count=0,joined!:()=>void;const signal=new Promise<void>(r=>joined=r),prepare=f.store.db.prepare.bind(f.store.db);
 f.store.db.prepare=(sql:string)=>{const statement=prepare(sql);if(sql==='SELECT input_hash,response FROM idempotency WHERE scope=? AND key=?'){
  const get=statement.get.bind(statement);statement.get=(...args:any[])=>{const value=get(...args);if(++count===2)joined();return value;};
 }return statement;};
 return signal;
}

function secondOwner(f:any){
 const secret='owned-test-session-'+randomUUID(),hash=(value:string)=>createHash('sha256').update(value).digest('hex'),now=Date.now();
 f.store.db.prepare('INSERT INTO owner_sessions(token_hash,created_at,last_seen_at) VALUES (?,?,?)').run(hash(secret),now,now);
 return {headers:{...f.headers,cookie:'session='+secret,'x-csrf-token':hash(secret+':csrf')},revoke:()=>f.store.db.prepare('UPDATE owner_sessions SET revoked=1 WHERE token_hash=?').run(hash(secret))};
}

for(const key of [undefined,'invalid-key'])test('history synchronization rejects '+(key?'malformed':'missing')+' idempotency key before observing provider',async t=>{
 const f=await fixture(t),result=await f.app.inject({method:'POST',url:'/api/v1'+f.path,headers:{...f.headers,...(key?{'idempotency-key':key}:{})},payload:f.body});
 assert.equal(result.statusCode,key?400:428,result.body);assert.equal(f.historyCalls,0);
 assert.equal((await f.read('/sessions/'+f.session.id+'/history')).json().data.length,0);
});

test('history command replays its exact original result without another observation or local event',async t=>{
 const f=await fixture(t),key=randomUUID(),first=await f.sync(key);assert.equal(first.statusCode,200,first.body);
 const history=(await f.read('/sessions/'+f.session.id+'/history')).json().data;
 const events=(await f.read('/sessions/'+f.session.id+'/events')).json().data;
 f.setLoad(async()=>({data:[],nextCursor:null}));
 const replay=await f.sync(key);assert.equal(replay.statusCode,200,replay.body);assert.deepEqual(replay.json().data,first.json().data);
 assert.equal(f.historyCalls,1);assert.deepEqual((await f.read('/sessions/'+f.session.id+'/history')).json().data,history);
 assert.deepEqual((await f.read('/sessions/'+f.session.id+'/events')).json().data,events);
 assert.equal(f.calls.some((c:any)=>c.method==='turn/start'||c.method==='turn/steer'),false);assert.equal(f.replies.length,0);
 const changed=await f.sync(key,{expected_thread_id:'different-thread'});assert.equal(changed.statusCode,409,changed.body);assert.equal(changed.json().error.code,'IDEMPOTENCY_KEY_REUSED');assert.equal(f.historyCalls,1);
});

test('same-key concurrent history requests share one successful read and retain the result for later retry',async t=>{
 const f=await fixture(t),key=randomUUID();let entered!:()=>void,release!:()=>void;
 const started=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r);
 f.setLoad(async()=>{entered();await gate;return {data:[],nextCursor:null};});
 const first=f.sync(key);await started;
 const joined=joinedReceiptLookup(f),follower=f.sync(key);
 // The original already looked up its receipt; this watcher sees follower + changed body.
 const c=await f.sync(key,{expected_thread_id:'another-thread'});await joined;
 assert.equal(c.statusCode,409,c.body);assert.equal(c.json().error.code,'IDEMPOTENCY_KEY_REUSED');
 release();const [a,b]=await Promise.all([first,follower]);assert.equal(a.statusCode,200,a.body);assert.equal(b.statusCode,200,b.body);
 assert.deepEqual(a.json().data,b.json().data);assert.equal(c.statusCode,409,c.body);assert.equal(c.json().error.code,'IDEMPOTENCY_KEY_REUSED');assert.equal(f.historyCalls,1);
 const later=await f.sync(key);assert.deepEqual(later.json().data,a.json().data);assert.equal(f.historyCalls,1);
});

for(const state of ['project','session','directory','owner'])test('cached history receipt remains subject to current '+state+' authority',async t=>{
 const f=await fixture(t),key=randomUUID(),first=await f.sync(key);assert.equal(first.statusCode,200,first.body);
 if(state==='project')f.store.db.prepare('UPDATE projects SET archived=1 WHERE id=?').run(f.p.id);
 if(state==='session')f.store.db.prepare('UPDATE collaboration_sessions SET active=0 WHERE id=?').run(f.session.id);
 if(state==='directory')f.store.db.prepare('UPDATE directory_grants SET revoked=1 WHERE id=?').run(f.grant.id);
 if(state==='owner')f.store.db.exec('UPDATE owner_sessions SET revoked=1');
 f.transport.connected=false;
 const denied=await f.sync(key);assert.equal(denied.statusCode,state==='owner'?401:state==='project'?409:403,denied.body);assert.equal(f.historyCalls,1);assert.equal(denied.json().data,undefined);
});

test('revocation during a history read denies original and follower without saving a success receipt',async t=>{
 const f=await fixture(t),key=randomUUID();let entered!:()=>void,release!:()=>void;
 const started=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r);
 f.setLoad(async()=>{entered();await gate;return {data:[],nextCursor:null};});
 const joined=joinedReceiptLookup(f),first=f.sync(key);await started;const follower=f.sync(key);
 await joined;f.store.db.exec('UPDATE owner_sessions SET revoked=1');release();
 for(const result of await Promise.all([first,follower])){assert.equal(result.statusCode,401,result.body);assert.equal(result.json().data,undefined);}
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM idempotency WHERE key=?').get(key)!.n,0);assert.equal(f.historyCalls,1);
});

test('failed observation has no success receipt and original key can retry without holding SQLite over provider await',async t=>{
 const f=await fixture(t),key=randomUUID();
 f.setLoad(async()=>{assert.equal(f.store.db.isTransaction,false);await new Promise<void>(r=>setImmediate(r));assert.equal(f.store.db.isTransaction,false);throw Error('PROVIDER_DISCONNECTED');});
 const failed=await f.sync(key);assert.equal(failed.statusCode,409,failed.body);assert.equal(f.store.db.prepare('SELECT count(*) n FROM idempotency WHERE key=?').get(key)!.n,0);
 f.setLoad(async()=>{assert.equal(f.store.db.isTransaction,false);return {data:[],nextCursor:null};});
 const recovered=await f.sync(key);assert.equal(recovered.statusCode,200,recovered.body);assert.equal(f.historyCalls,2);
 f.transport.connected=false;const replay=await f.sync(key);assert.equal(replay.statusCode,200,replay.body);assert.deepEqual(replay.json().data,recovered.json().data);assert.equal(f.historyCalls,2);
});

test('successful history receipt survives closing and reopening the real file-backed store without a provider process',async t=>{
 const f=await fixture(t,true),key=randomUUID(),first=await f.sync(key);assert.equal(first.statusCode,200,first.body);
 const identity={...f.store.identity};await f.app.close();
 const close=f.store.close;f.store.close=()=>{if(f.store.db.isOpen)close();};f.store.close();
 const reopened=openStore(resolve(f.workspaceRoot,'board.sqlite'));const app=buildLocalApp({store:reopened,pairingCode:'f'.repeat(64),testPort:3210});
 try{
  assert.deepEqual(reopened.identity,identity);
  const replay=await app.inject({method:'POST',url:'/api/v1'+f.path,headers:{...f.headers,'idempotency-key':key},payload:f.body});
  assert.equal(replay.statusCode,200,replay.body);assert.deepEqual(replay.json().data,first.json().data);
  assert.equal(f.historyCalls,1);assert.equal(reopened.db.prepare("SELECT count(*) n FROM provider_effects WHERE kind IN ('send','reply')").get()!.n,0);
 }finally{await app.close();reopened.close();}
});

test('a same-key follower checks its own owner session after the original authorized read succeeds',async t=>{
 const f=await fixture(t),key=randomUUID(),secret='owned-test-session-'+randomUUID(),hash=(value:string)=>createHash('sha256').update(value).digest('hex'),now=Date.now();
 f.store.db.prepare('INSERT INTO owner_sessions(token_hash,created_at,last_seen_at) VALUES (?,?,?)').run(hash(secret),now,now);
 const followerHeaders={...f.headers,cookie:'session='+secret,'x-csrf-token':hash(secret+':csrf'),'idempotency-key':key};
 let entered!:()=>void,release!:()=>void;const started=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r);
 f.setLoad(async()=>{entered();await gate;return {data:[],nextCursor:null};});
 const joined=joinedReceiptLookup(f),first=f.sync(key);await started;
 const follower=f.app.inject({method:'POST',url:'/api/v1'+f.path,headers:followerHeaders,payload:f.body});
 await joined;f.store.db.prepare('UPDATE owner_sessions SET revoked=1 WHERE token_hash=?').run(hash(secret));release();
 const [original,denied]=await Promise.all([first,follower]);assert.equal(original.statusCode,200,original.body);assert.equal(denied.statusCode,401,denied.body);assert.equal(denied.json().data,undefined);
 assert.equal(f.historyCalls,1);const replay=await f.sync(key);assert.equal(replay.statusCode,200,replay.body);assert.deepEqual(replay.json().data,original.json().data);
});

test('authorized follower retries an observation when only the original owner session expires',async t=>{
 const f=await fixture(t),key=randomUUID(),other=secondOwner(f),joined=joinedReceiptLookup(f);
 let entered!:()=>void,release!:()=>void;const started=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r);
 f.setLoad(async()=>{entered();await gate;return {data:[],nextCursor:null};});
 const first=f.sync(key);await started;
 const follower=f.app.inject({method:'POST',url:'/api/v1'+f.path,headers:{...other.headers,'idempotency-key':key},payload:f.body});
 await joined;f.store.db.exec('UPDATE owner_sessions SET revoked=1 WHERE token_hash NOT IN (SELECT token_hash FROM owner_sessions ORDER BY rowid DESC LIMIT 1)');release();
 const [a,b]=await Promise.all([first,follower]);assert.equal(a.statusCode,401,a.body);assert.equal(b.statusCode,200,b.body);assert.equal(f.historyCalls,2);
});

test('a revoked follower cannot receive a provider failure from another owner request',async t=>{
 const f=await fixture(t),key=randomUUID(),other=secondOwner(f),joined=joinedReceiptLookup(f);
 let entered!:()=>void,release!:()=>void;const started=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r);
 f.setLoad(async()=>{entered();await gate;throw Error('PROVIDER_DISCONNECTED');});
 const first=f.sync(key);await started;
 const follower=f.app.inject({method:'POST',url:'/api/v1'+f.path,headers:{...other.headers,'idempotency-key':key},payload:f.body});
 await joined;other.revoke();release();const [a,b]=await Promise.all([first,follower]);
 assert.equal(a.statusCode,409,a.body);assert.equal(a.json().error.code,'PROVIDER_DISCONNECTED');assert.equal(b.statusCode,401,b.body);assert.equal(f.historyCalls,1);
});

test('receipt storage failure is retryable service unavailability and recovers with the original key',async t=>{
 const f=await fixture(t),key=randomUUID();
 f.store.db.exec("CREATE TEMP TRIGGER owned_receipt_failure BEFORE INSERT ON idempotency WHEN NEW.scope LIKE '%/history/sync' BEGIN SELECT RAISE(ABORT,'owned receipt failure'); END");
 const failed=await f.sync(key);assert.equal(failed.statusCode,503,failed.body);assert.equal(failed.json().error.code,'SERVICE_UNAVAILABLE');assert.equal(failed.json().error.retryable,true);
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM idempotency WHERE key=?').get(key)!.n,0);assert.equal(f.store.db.isTransaction,false);
 f.store.db.exec('DROP TRIGGER owned_receipt_failure');const retry=await f.sync(key);assert.equal(retry.statusCode,200,retry.body);
 const replay=await f.sync(key);assert.deepEqual(replay.json().data,retry.json().data);assert.equal(f.historyCalls,2);
});
