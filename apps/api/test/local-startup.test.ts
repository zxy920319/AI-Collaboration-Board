import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localFixture} from './local-fixture.ts';

test('login startup setting is owner-only and uses its current native version',async t=>{
 let enabled=true;const status=()=>({id:'startup',available:true,enabled,managed:true,reason:null,etag:'"startup-'+enabled+'"'});
 const f=await localFixture(t,Date.now,undefined,{startup:{getStatus:status,setEnabled:value=>{enabled=value;return status();}}});
 const first=await f.read('/local/startup');assert.equal(first.statusCode,200,first.body);assert.equal(first.json().data.enabled,true);
 assert.equal((await f.write('POST','/local/startup',{enabled:false},'"stale"')).statusCode,412);
 const saved=await f.write('POST','/local/startup',{enabled:false},first.json().data.etag);assert.equal(saved.statusCode,200,saved.body);assert.equal(saved.json().data.enabled,false);assert.equal((await f.read('/local/startup')).json().data.enabled,false);
});
test('uninstalled startup control reports unavailable without changing the user registry',async t=>{
 const f=await localFixture(t);const r=await f.read('/local/startup');assert.equal(r.statusCode,200,r.body);assert.equal(r.json().data.available,false);assert.equal((await f.write('POST','/local/startup',{enabled:true},r.json().data.etag)).statusCode,409);
});
