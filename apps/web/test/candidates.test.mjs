import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApi} from '../src/api.js';
const id='719f9ad1-5d05-4ada-8b2f-f50657c333c2',project='8aba7a8a-d28e-4ab8-a226-f1cbece1b05a';
const record={id,etag:'"candidate-v1"',project_id:project,state:'proposed',body:'\nOriginal candidate',revision:1,source:{retro_id:project,revision:1,sha256:'a'.repeat(64)},implementation:{status:'not_approved'}};
function client(data){return createApi(async url=>({ok:true,status:200,json:async()=>({data:url.endsWith('/auth/csrf')?{csrf_token:'local-csrf'}:data})}));}
test('a valid candidate receipt is distinct from a task archived flag or provider acceptance',async()=>{
 const api=client(record),result=await api.send(api.operation('POST','/projects/'+project+'/knowledge-candidates',{body:record.body}));assert.deepEqual(result.data,record);
});
test('malformed candidate identity/source/status cannot discard its retained original command',async()=>{
 for(const response of [{...record,state:'accepted'},{...record,source:null},{...record,source:{...record.source,sha256:'bad'}},{...record,implementation:{status:'done'}},{...record,id:'wrong'}]){
  const api=client(response);await assert.rejects(api.send(api.operation('POST','/knowledge-candidates/'+id+'/review',{decision:'approve'},record.etag)),e=>e.code==='DELIVERY_UNKNOWN');
 }
});

test('approval receipt must prove the submitted decision instead of returning the unchanged proposed record',async()=>{
 const input={decision:'approve',classification:'recommendation',target:{kind:'instruction',document_id:project},receipt:'Owner checked source and scope'};
 const approved={...record,state:'approved',approval:{...input,actor_id:project},implementation:{status:'pending'}};
 for(const response of [record,{...approved,approval:{...approved.approval,classification:'project_fact'}},{...approved,approval:{...approved.approval,receipt:'Different review'}}]){
  const api=client(response);await assert.rejects(api.send(api.operation('POST','/knowledge-candidates/'+id+'/review',input,record.etag)),e=>e.code==='DELIVERY_UNKNOWN');
 }
 const api=client(approved);assert.equal((await api.send(api.operation('POST','/knowledge-candidates/'+id+'/review',input,record.etag))).data.state,'approved');
});

test('implementation receipt must identify the exact publication and excerpt that were submitted',async()=>{
 const input={kind:'publication',revision:2,sha256:'b'.repeat(64),excerpt:'Exact original',receipt:'Owner checked publication'},implemented={...record,state:'implemented',implementation:{status:'applied_to_revision',...input}};
 for(const response of [record,{...implemented,implementation:{...implemented.implementation,revision:1}},{...implemented,implementation:{...implemented.implementation,excerpt:'Unrelated original'}}]){
  const api=client(response);await assert.rejects(api.send(api.operation('POST','/knowledge-candidates/'+id+'/implementation',input,record.etag)),e=>e.code==='DELIVERY_UNKNOWN');
 }
 const api=client(implemented);assert.equal((await api.send(api.operation('POST','/knowledge-candidates/'+id+'/implementation',input,record.etag))).data.state,'implemented');
});
