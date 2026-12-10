import assert from 'node:assert/strict';
import {test} from 'node:test';
import {localFixture} from './local-fixture.ts';
test('ordinary local navigation gets its own owner session while cross-site and embedded requests are denied',async t=>{
 const f=await localFixture(t,Date.now,undefined,{browserAccess:true});const headers={host:f.headers.host,'sec-fetch-site':'none','sec-fetch-mode':'navigate','sec-fetch-dest':'document'};
 const response=await f.app.inject({url:'/api/v1/local/browser-session?return_to=%2F',headers});assert.equal(response.statusCode,302,response.body);const cookie=String(response.headers['set-cookie']).split(';')[0]!;assert.ok(cookie.startsWith('witchup_'));assert.equal((await f.app.inject({url:'/api/v1/projects',headers:{host:f.headers.host,cookie}})).statusCode,200);
 for(const extra of [{'sec-fetch-site':'cross-site'},{'sec-fetch-dest':'iframe'},{'sec-fetch-mode':'cors'}])assert.equal((await f.app.inject({url:'/api/v1/local/browser-session',headers:{...headers,...extra}})).statusCode,403);
 assert.equal((await f.app.inject({url:'/api/v1/local/browser-session',headers:{host:f.headers.host}})).statusCode,403);
 assert.equal((await f.app.inject({url:'/api/v1/local/browser-session?return_to=https%3A%2F%2Fexample.com',headers})).statusCode,400);
});
test('native browser actions require owner authority and a bounded known action',async t=>{
 let calls=0;const f=await localFixture(t,Date.now,undefined,{browserAccess:true,nativeBridge:async input=>{calls++;assert.ok(input.ownerSessionToken);return {owner:'owner',drafts:{}};}});
 const body={name:'__acbReadDrafts',args:[],page_id:'01900000-0000-7000-8000-000000000001',page_url:f.headers.origin+'/'};
 const response=await f.write('POST','/local/native',body);assert.equal(response.statusCode,200,response.body);assert.equal(calls,1);
 assert.equal((await f.write('POST','/local/native',{...body,name:'__proto__'})).statusCode,400);
 assert.equal((await f.write('POST','/local/native',{...body,page_url:'https://example.com/'})).statusCode,403);
});
