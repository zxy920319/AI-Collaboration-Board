import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDraftFile} from '../drafts.mjs';
import {recoveryOperation} from '../../web/src/recovery-model.js';

test('native recovery draft persists only a bounded exact-file descriptor and original key, never package bytes or arbitrary fields',t=>{
 const root=mkdtempSync(join(tmpdir(),'acb-recovery-draft-'));t.after(()=>{assert.ok(root.startsWith(join(tmpdir(),'acb-recovery-draft-')));rmSync(root,{recursive:true,force:true});});const file=join(root,'drafts.json'),store=createDraftFile(file,'owner'),id='338e78c6-40ea-4fc6-9d0d-b867850cd074',key='acb:draft:v1:recovery-state:'+id+':'+id,hash='a'.repeat(64),state={version:1,phase:'unknown',operation:recoveryOperation({name:'original.json',size:1024,sha256:hash,bundle_hash:hash},hash),preview:{schema_version:2,preview_hash:hash,object_count:1,warnings:['No automatic replay'],can_apply:true},report:null};store.set(key,JSON.stringify(state));assert.equal(createDraftFile(file,'owner').read()[key],JSON.stringify(state));for(const bad of [{...state,body:'forbidden'},{...state,operation:{...state.operation,body:'forbidden'}},{...state,operation:{...state.operation,descriptor:{...state.operation.descriptor,bytes:'forbidden'}}}])assert.throws(()=>store.set(key,JSON.stringify(bad)),/INVALID_DRAFT/);assert.equal(store.read()[key],JSON.stringify(state));store.set(key,null);assert.equal(store.read()[key],undefined);
});

test('bounded project background stages persist their original upload and PATCH keys across native reopen',t=>{
 const root=mkdtempSync(join(tmpdir(),'acb-background-draft-'));t.after(()=>{assert.ok(root.startsWith(join(tmpdir(),'acb-background-draft-')));rmSync(root,{recursive:true,force:true});});
 const file=join(root,'drafts.json'),store=createDraftFile(file,'owner'),id='338e78c6-40ea-4fc6-9d0d-b867850cd074',key='acb:draft:v1:background-state:'+id+':root';
 const raw=JSON.stringify({etag:'"v1"',pending:{binary:true,key:id,descriptor:{name:'image.png',size:128,media_type:'image/png',sha256:'a'.repeat(64)}}});store.set(key,raw);
 assert.equal(createDraftFile(file,'owner').read()[key],raw);assert.throws(()=>store.set(key,'x'.repeat(32769)),/INVALID_DRAFT/);assert.throws(()=>store.set('acb:draft:v1:background:arbitrary',raw),/INVALID_DRAFT/);
});

test('rejected native draft update never poisons committed map or later writes',t=>{
  const root=mkdtempSync(join(tmpdir(),'acb-draft-'));t.after(()=>{assert.ok(root.startsWith(join(tmpdir(),'acb-draft-')));rmSync(root,{recursive:true,force:true});});
  const store=createDraftFile(join(root,'drafts.json'),'owner');const key='acb:draft:v1:new-project';
  store.set(key,JSON.stringify({name:'before'}));
  assert.throws(()=>store.set(key,'x'.repeat(32769)),/INVALID_DRAFT/);
  assert.equal(JSON.parse(store.read()[key]).name,'before');
  store.set(key,JSON.stringify({name:'after'}));assert.equal(JSON.parse(store.read()[key]).name,'after');
  assert.equal(JSON.parse(createDraftFile(join(root,'drafts.json'),'owner').read()[key]).name,'after');
});

test('native conversation and original provider-request drafts persist through reload within the fixed key scope',t=>{const root=mkdtempSync(join(tmpdir(),'acb-conversation-draft-'));t.after(()=>{assert.ok(root.startsWith(join(tmpdir(),'acb-conversation-draft-')));rmSync(root,{recursive:true,force:true});});const file=join(root,'drafts.json'),store=createDraftFile(file,'owner'),id='338e78c6-40ea-4fc6-9d0d-b867850cd074',key='acb:draft:v1:conversation:'+id+':'+id+':'+id,requestKey=key+':request:'+id;store.set(key,JSON.stringify({values:{text:'\n中文'},pending:{body:'x'.repeat(50000),key:id}}));store.set(requestKey,JSON.stringify({values:{question:'Answer'},pending:null}));const reopened=createDraftFile(file,'owner').read();assert.equal(JSON.parse(reopened[key]).values.text,'\n中文');assert.equal(JSON.parse(reopened[requestKey]).values.question,'Answer');assert.throws(()=>store.set(key+':arbitrary-path',JSON.stringify({})),/INVALID_DRAFT/);});

test('reference drafts retain original metadata and upload descriptors without binary data',t=>{const prefix=join(tmpdir(),'acb-reference-draft-'),root=mkdtempSync(prefix);t.after(()=>{assert.ok(root.startsWith(prefix));rmSync(root,{recursive:true,force:true});});const file=join(root,'drafts.json'),key='acb:draft:v1:reference-new:338e78c6-40ea-4fc6-9d0d-b867850cd074:root',value=JSON.stringify({values:{provenance:'\nOriginal source'},uploadPending:{key:'fixed',descriptor:{sha256:'a'.repeat(64),size:12,media_type:'image/png',name:'source.png'}}}),store=createDraftFile(file,'owner');store.set(key,value);assert.equal(createDraftFile(file,'owner').read()[key],value);});

test('scoped retrospective drafts retain long exact reports and original requests across native restart',t=>{
 const prefix=join(tmpdir(),'acb-retro-draft-'),root=mkdtempSync(prefix);t.after(()=>{assert.ok(root.startsWith(prefix));rmSync(root,{recursive:true,force:true});});
 const file=join(root,'drafts.json'),id='338e78c6-40ea-4fc6-9d0d-b867850cd074',store=createDraftFile(file,'owner');
 const value=JSON.stringify({values:{body:'\n'+('Original evidence. '.repeat(4000))},pending:{key:id,body:'Fixed original request'}});
 const keys=['retrospectiveticket-new:'+id+':'+id,'retrospectiveboard-new:'+id+':'+id,'retrospectiveboard-new:'+id+':root','retrospective-edit:'+id+':'+id].map(k=>'acb:draft:v1:'+k);
 for(const key of keys)store.set(key,value);
 const reopened=createDraftFile(file,'owner');for(const key of keys)assert.equal(reopened.read()[key],value);
 assert.throws(()=>store.set(keys[0]+':path',value),/INVALID_DRAFT/);
});

test('candidate proposal and owner-confirmation drafts retain separate exact commands after native restart',t=>{
 const prefix=join(tmpdir(),'acb-candidate-draft-'),root=mkdtempSync(prefix);t.after(()=>{assert.ok(root.startsWith(prefix));rmSync(root,{recursive:true,force:true});});const file=join(root,'drafts.json'),id='338e78c6-40ea-4fc6-9d0d-b867850cd074',store=createDraftFile(file,'owner');
 const value=JSON.stringify({values:{body:'\n'+('Exact original. '.repeat(4000))},pending:{stage:'action',operation:{key:id,body:'Confirmed narrow scope'}}});
 for(const key of ['candidateproposal-new:'+id+':'+id,'candidate-edit:'+id+':'+id]){store.set('acb:draft:v1:'+key,value);assert.equal(createDraftFile(file,'owner').read()['acb:draft:v1:'+key],value);}
 assert.throws(()=>store.set('acb:draft:v1:candidate-edit:'+id+':'+id+':path',value),/INVALID_DRAFT/);
});

test('owner exception drafts preserve the original decision and request after a native reopen',t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-assessment-draft-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const file=join(root,'drafts.json'),store=createDraftFile(file,'owner'),id='338e78c6-40ea-4fc6-9d0d-b867850cd074',key='acb:draft:v1:assessmentaction-state:'+id+':'+id;
 const raw=JSON.stringify({mode:'waive',values:{reason:'User explicitly waived scope',criterion_ids:['AC-1']},pending:{method:'POST',path:'/tickets/'+id+'/acceptance-waivers',key:id,etag:'"original-v1"',body:'{"criterion_ids":["AC-1"],"task_version":1,"reason":"User explicitly waived scope"}'}});store.set(key,raw);assert.equal(createDraftFile(file,'owner').read()[key],raw);
});
