import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createBackgroundClaims} from '../background-claims.mjs';
test('native background slots isolate writers, reject stale deletion and recover unclaimed original after close',()=>{
 const claims=createBackgroundClaims(),a=new EventEmitter(),b=new EventEmitter(),id='338e78c6-40ea-4fc6-9d0d-b867850cd074',scope='acb:draft:v1:background-state:'+id+':',saved={};
 const first=claims.claim(a,scope,saved);saved[first.key]=JSON.stringify({pending:{key:id}});const second=claims.claim(b,scope,saved);assert.notEqual(first.key,second.key);assert.throws(()=>claims.assertWrite(b,first.key),/DRAFT_IN_USE/);claims.assertWrite(a,first.key);assert.throws(()=>claims.claim(b,scope,saved,first.key),/DRAFT_IN_USE/);
 a.emit('close');const c=new EventEmitter(),recovered=claims.claim(c,scope,saved);assert.equal(recovered.key,first.key);assert.equal(recovered.raw,saved[first.key]);assert.throws(()=>claims.assertWrite(a,first.key),/DRAFT_IN_USE/);
});

test('native recovery restart prioritizes unresolved Apply and exposes every saved record for explicit owner selection',()=>{
 const id='338e78c6-40ea-4fc6-9d0d-b867850cd074',scope='acb:draft:v1:recovery-state:'+id+':',saved={},before=createBackgroundClaims('recovery'),a=new EventEmitter(),b=new EventEmitter(),first=before.claim(a,scope,saved);saved[first.key]=JSON.stringify({phase:'prepared',operation:{descriptor:{name:'prepared.json'}}});const second=before.claim(b,scope,saved);saved[second.key]=JSON.stringify({phase:'unknown',operation:{descriptor:{name:'uncertain.json'}}});a.emit('close');b.emit('close');const restarted=createBackgroundClaims('recovery'),c=new EventEmitter(),selected=restarted.claim(c,scope,saved);assert.equal(selected.key,second.key);assert.equal(selected.alternatives.length,1);assert.equal(selected.alternatives[0].phase,'prepared');assert.equal(selected.alternatives[0].filename,'prepared.json');assert.equal(restarted.claim(c,scope,saved,first.key).key,first.key);assert.equal(restarted.claim(c,scope,saved).key,second.key,'Reopening surfaces the unresolved Apply again');
});
