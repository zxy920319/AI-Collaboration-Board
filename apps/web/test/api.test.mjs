import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createApi,ApiError} from '../src/api.js';

test('mutation retry retains exact UUID/body/ETag and never exposes CSRF or credentials in URL',async()=>{
  const calls=[];let fail=true;
  const api=createApi(async(url,options={})=>{
    calls.push({url,options});
    if(url.endsWith('/auth/csrf')) return Response.json({data:{csrf_token:'cookie-bound-nonce'}});
    if(fail) {fail=false;throw new TypeError('network lost');}
    return Response.json({data:{id:'338e78c6-40ea-4fc6-9d0d-b867850cd074',etag:'"v2"',name:'Before',key:'PRJ',archived:false},meta:{replayed:true}});
  });
  const body={name:'Before'};const operation=api.operation('PATCH','/projects/id',body,'"version1"');body.name='After';
  await assert.rejects(api.send(operation),error=>error instanceof ApiError&&error.code==='DELIVERY_UNKNOWN');
  assert.equal((await api.send(operation)).meta.replayed,true);
  assert.equal(calls.length,3);
  for(const call of calls.slice(1)) {
    assert.equal(call.options.body,'{"name":"Before"}');
    assert.equal(call.options.headers['Idempotency-Key'],operation.key);
    assert.equal(call.options.headers['If-Match'],'"version1"');
    assert.equal(call.options.headers['X-CSRF-Token'],'cookie-bound-nonce');
    assert.equal(call.options.credentials,'same-origin');
    assert.ok(!call.url.includes('nonce'));
  }
});

test('malformed mutation envelopes and failed CSRF recovery remain delivery unknown',async()=>{
  for(const body of [null,{data:null},{data:{}},{data:{id:'invalid'}}]) {
    const api=createApi(async url=>url.endsWith('/auth/csrf')?Response.json({data:{csrf_token:'nonce'}}):Response.json(body));
    await assert.rejects(api.send(api.operation('POST','/projects',{name:'Draft'})),error=>error.code==='DELIVERY_UNKNOWN');
  }
  const api=createApi(async()=>{throw new TypeError('no connection');});
  const operation=api.operation('POST','/projects',{name:'Previously uncertain'});
  await assert.rejects(api.send(operation),error=>error.code==='DELIVERY_UNKNOWN');
});

test('explicit conflicts surface without automatic overwrite; response errors are not trusted as HTML',async()=>{
  const api=createApi(async url=>url.endsWith('/auth/csrf')?Response.json({data:{csrf_token:'nonce'}}):Response.json({error:{code:'VERSION_MISMATCH',message:'<script>unsafe</script>'}},{status:412}));
  await assert.rejects(api.send(api.operation('PATCH','/projects/id',{name:'Draft'},'"old"')),error=>error.status===412&&error.code==='VERSION_MISMATCH'&&!error.message.includes('<script>'));
});
test('freshness gate blocks mutation dispatch without changing original UUID/body/ETag and can recover',async()=>{let requests=0,stale=true;const api=createApi(async url=>{requests++;return url.endsWith('/auth/csrf')?Response.json({data:{csrf_token:'nonce'}}):Response.json({data:{id:'12345678-1234-4234-8234-123456789012',etag:'"new"',archived:false,name:'Project',key:'SAFE'}});});api.setBeforeMutation(async()=>{if(stale)throw Object.assign(Error('stale'),{code:'CONNECTION_STALE'});});const operation=api.operation('PATCH','/projects/12345678-1234-4234-8234-123456789012',{name:'Draft'},'"old"'),original=JSON.stringify(operation);await assert.rejects(api.send(operation),e=>e.code==='CONNECTION_STALE');assert.equal(requests,0);assert.equal(JSON.stringify(operation),original);stale=false;await api.send(operation);assert.equal(requests,2);assert.equal(JSON.stringify(operation),original);});

test('native directory and conversation response envelopes are validated without treating a provider turn as task Done',async()=>{const id='338e78c6-40ea-4fc6-9d0d-b867850cd074',session='9a91a825-7032-45a1-8491-a302e5d5c040';for(const [path,body,data] of [['/local/directories/pick',{purpose:'project',access:'read'},{id,display_label:'Workspace',access:'read',revoked:false}],['/sessions/'+session+'/binding',{thread_id:null},{id:session,etag:'v2',binding_mode:'managed',thread_id:'owned',runtime:'idle',provider_auth:'auth_required',capabilities:{turn_start:false}}],['/sessions/'+session+'/send',{ticket_id:id,expected_thread_id:'owned',expected_assignment_epoch:3,snapshot_id:id},{id,etag:'v1',session_id:session,ticket_id:id,thread_id:'owned',status:'accepted',mode:'start',snapshot_id:id,expected_assignment_epoch:3}]] ){const api=createApi(async url=>Response.json(url.endsWith('/auth/csrf')?{data:{csrf_token:'nonce'}}:{data}));assert.deepEqual((await api.send(api.operation('POST',path,body))).data,data);const bad=createApi(async url=>Response.json(url.endsWith('/auth/csrf')?{data:{csrf_token:'nonce'}}:{data:{id,etag:'v1'}}));await assert.rejects(bad.send(bad.operation('POST',path,body)),e=>e.code==='DELIVERY_UNKNOWN');}});

test('explicit history synchronization accepts only bounded well-formed read receipts',async()=>{const sid='9a91a825-7032-45a1-8491-a302e5d5c040',data={complete:false,items_observed:1000,omitted_items:2,observed_at:'2026-12-02T18:00:00.000Z'};for(const value of [data,{...data,complete:'yes'},{...data,items_observed:1001},{...data,omitted_items:1001}]){const api=createApi(async url=>Response.json(url.endsWith('/auth/csrf')?{data:{csrf_token:'nonce'}}:{data:value})),operation=api.operation('POST','/sessions/'+sid+'/history/sync',{expected_thread_id:'owned'});if(value===data)assert.deepEqual((await api.send(operation)).data,data);else await assert.rejects(api.send(operation),e=>e.code==='DELIVERY_UNKNOWN');}});

test('binary uploads preserve original keys and verify exact file bytes before any retry dispatch',async()=>{const {attachmentBytes}=await import('../src/reference-model.js'),project='338e78c6-40ea-4fc6-9d0d-b867850cd074',id='9a91a825-7032-45a1-8491-a302e5d5c040',file=new File(['test bytes'],'test.png',{type:'image/png'}),{descriptor}=await attachmentBytes(file),calls=[];const data={id,etag:'v1',project_id:project,sha256:descriptor.sha256,media_type:'image/png',byte_length:10,width:1,height:1,frames:1,created_at:'2026-12-03T00:00:00Z'},api=createApi(async(url,options)=>{calls.push({url,options});return Response.json(url.endsWith('/auth/csrf')?{data:{csrf_token:'nonce'}}:{data});}),op=api.binaryOperation('/projects/'+project+'/attachments',descriptor),original=JSON.stringify(op);assert.deepEqual((await api.upload(op,file)).data,data);assert.equal(JSON.stringify(op),original);assert.equal(calls[1].options.headers['Idempotency-Key'],op.key);assert.equal(calls[1].options.headers['Content-Type'],'image/png');assert.ok(calls[1].options.body instanceof ArrayBuffer);await assert.rejects(api.upload(op,new File(['changed bytes'],'test.png',{type:'image/png'})),e=>e.code==='FILE_CONTENT_CHANGED');assert.equal(calls.length,2);assert.ok(!original.includes('test bytes'));});

test('local owner actions use cookie CSRF and constrain session opening and connection revocation routes',async()=>{
 const calls=[];const api=createApi(async(url,options={})=>{calls.push({url,options});if(url.endsWith('/auth/csrf'))return Response.json({data:{csrf_token:'cookie-csrf'}});return Response.json({data:{opened:true,reason:null}});});
 const id='01900000-0000-7000-8000-000000000001';assert.equal((await api.localAction('POST','/sessions/'+id+'/open-original',{})).data.opened,true);assert.equal(calls[1].options.headers['X-CSRF-Token'],'cookie-csrf');assert.equal(calls[1].options.credentials,'same-origin');await assert.rejects(api.localAction('POST','https://foreign.invalid/',{}),/INVALID_OPERATION/);
});

test('unknown connection delivery retains the original request key and ETag until reconciled',async()=>{
 let lost=true;const sent=[];const api=createApi(async(url,options={})=>{if(url.endsWith('/auth/csrf'))return Response.json({data:{csrf_token:'cookie-csrf'}});sent.push(options);if(lost){lost=false;throw Error('response lost');}return Response.json({data:{id:'codex',etag:'"connection-v1"',connected:true}});});
 await assert.rejects(api.localAction('POST','/local/codex-connection',{confirm_all_projects:true},'"connection-v0"'),error=>error.code==='DELIVERY_UNKNOWN');await api.localAction('POST','/local/codex-connection',{confirm_all_projects:true},'"connection-v0"');assert.equal(sent[0].headers['Idempotency-Key'],sent[1].headers['Idempotency-Key']);assert.equal(sent[0].headers['If-Match'],sent[1].headers['If-Match']);
});

test('an uncertain management permission update retains its original key until the requested grant set is observed',async()=>{
  let lost=true;const sent=[];
  const api=createApi(async(url,options={})=>{
    if(url.endsWith('/auth/csrf'))return Response.json({data:{csrf_token:'cookie-csrf'}});
    sent.push(options);
    if(lost){lost=false;throw new TypeError('Response lost');}
    return Response.json({data:{connected:true,authorized:true,etag:'"connection-v2"',scopes:['read','plan:write','instruction:publish']}});
  });
  const path='/local/codex-connection',body={confirm_all_projects:true,management_scopes:['instruction:publish']};
  await assert.rejects(api.localAction('POST',path,body,'"connection-v1"'));
  api.observeConnection({connected:true,authorized:true,scopes:['read','plan:write']});
  await assert.rejects(api.localAction('POST',path,{confirm_all_projects:true,management_scopes:['review:write']},'"connection-v1"'),error=>error.code==='PENDING_OPERATION_REQUIRES_RETRY');
  await api.localAction('POST',path,body,'"connection-v1"');
  assert.equal(sent.length,2);assert.equal(sent[0].headers['Idempotency-Key'],sent[1].headers['Idempotency-Key']);assert.equal(sent[0].headers['If-Match'],sent[1].headers['If-Match']);
});
