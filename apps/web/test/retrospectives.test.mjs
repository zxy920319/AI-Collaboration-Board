import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApi} from '../src/api.js';
const id='719f9ad1-5d05-4ada-8b2f-f50657c333c2',project='8aba7a8a-d28e-4ab8-a226-f1cbece1b05a';
const record={id,etag:'"retro-v1"',project_id:project,state:'draft',body:'\nOriginal report',revision:1,
 provenance:{source:'owner_confirmed',actor_id:project,session_id:null,user_instruction:'Explicit review'}};
function client(data){return createApi(async url=>({ok:true,status:200,json:async()=>({data:url.endsWith('/auth/csrf')?{csrf_token:'local-csrf'}:data})}));}
test('valid retrospective receipts acknowledge a document without requiring a task archived flag',async()=>{
 const api=client(record),result=await api.send(api.operation('POST','/projects/'+project+'/retrospectives',{body:record.body}));
 assert.deepEqual(result.data,record);
});
test('malformed retrospective success stays unresolved instead of discarding its original command',async()=>{
 for(const response of [{...record,state:'accepted'},{...record,revision:0},{...record,provenance:null},{...record,id:'wrong'}]){
  const api=client(response);await assert.rejects(api.send(api.operation('PATCH','/retrospectives/'+id,{body:record.body},record.etag)),e=>e.code==='DELIVERY_UNKNOWN');
 }
});
