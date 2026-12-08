import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDraftFile} from '../drafts.mjs';
import {branchingDraftKey} from '../../web/src/branching.js';
test('PR and integration intent uses a native-accepted project/ticket key and survives restart unchanged',t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-branching-draft-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const project='338e78c6-40ea-4fc6-9d0d-b867850cd074',ticket='6685cff1-7ce1-42b7-89ab-c4d29442b195',key=branchingDraftKey(project,ticket),file=join(root,'drafts.json');
 const pending={method:'POST',path:'/tickets/'+ticket+'/pull-request',body:JSON.stringify({summary:'x'.repeat(20000),tests:[{evidence:'y'.repeat(20000)}]}),key:project,etag:'"v1"'},raw=JSON.stringify({pending});
 createDraftFile(file,'owner').set(key,raw);assert.equal(createDraftFile(file,'owner').read()[key],raw);assert.equal(createDraftFile(file,'another-owner').read()[key],undefined);
 const reopened=createDraftFile(file,'owner');reopened.set(key,null);assert.equal(reopened.read()[key],undefined);assert.throws(()=>reopened.set('acb:draft:v1:branching:arbitrary',raw),/INVALID_DRAFT/);
});
