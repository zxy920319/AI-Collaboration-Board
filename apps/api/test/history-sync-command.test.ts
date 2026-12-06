import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {nativeWriteFixture} from './native-write-fixture.ts';

async function fixture(t:any){
 const f=await nativeWriteFixture(t);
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
 const follower=f.sync(key),changed=f.sync(key,{expected_thread_id:'another-thread'});
 release();const [a,b,c]=await Promise.all([first,follower,changed]);assert.equal(a.statusCode,200,a.body);assert.equal(b.statusCode,200,b.body);
 assert.deepEqual(a.json().data,b.json().data);assert.equal(c.statusCode,409,c.body);assert.equal(c.json().error.code,'IDEMPOTENCY_KEY_REUSED');assert.equal(f.historyCalls,1);
 const later=await f.sync(key);assert.deepEqual(later.json().data,a.json().data);assert.equal(f.historyCalls,1);
});
