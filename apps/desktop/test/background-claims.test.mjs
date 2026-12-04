import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createBackgroundClaims} from '../background-claims.mjs';
test('native background slots isolate writers, reject stale deletion and recover unclaimed original after close',()=>{
 const claims=createBackgroundClaims(),a=new EventEmitter(),b=new EventEmitter(),id='338e78c6-40ea-4fc6-9d0d-b867850cd074',scope='acb:draft:v1:background-state:'+id+':',saved={};
 const first=claims.claim(a,scope,saved);saved[first.key]=JSON.stringify({pending:{key:id}});const second=claims.claim(b,scope,saved);assert.notEqual(first.key,second.key);assert.throws(()=>claims.assertWrite(b,first.key),/DRAFT_IN_USE/);claims.assertWrite(a,first.key);assert.throws(()=>claims.claim(b,scope,saved,first.key),/DRAFT_IN_USE/);
 a.emit('close');const c=new EventEmitter(),recovered=claims.claim(c,scope,saved);assert.equal(recovered.key,first.key);assert.equal(recovered.raw,saved[first.key]);assert.throws(()=>claims.assertWrite(a,first.key),/DRAFT_IN_USE/);
});
