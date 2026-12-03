import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLocalApp } from '../src/local/app.ts';
import { openStore } from '../src/local/store.ts';

const origin='http://127.0.0.1:3210';
const base={host:'127.0.0.1:3210',origin};
const pairingCode='a'.repeat(64);
const cookieOf=(response:{headers:Record<string,unknown>}) => (response.headers['set-cookie'] as string[] | string).toString().split(';')[0]!;

test('one-use bootstrap requires origin and cookie-bound CSRF; returns only owner capability envelope',async t=>{
  const store=openStore(':memory:');const app=buildLocalApp({store,pairingCode,testPort:3210});
  t.after(async()=>{await app.close();store.close();});
  assert.equal((await app.inject({url:'/api/v1/local/app',headers:base})).statusCode,401);
  const nonce=await app.inject({url:'/api/v1/auth/csrf',headers:base});
  const csrf=nonce.json().data.csrf_token;const cookie=cookieOf(nonce);
  const payload={pairing_code:pairingCode,locale:'zh-CN'};
  assert.equal((await app.inject({method:'POST',url:'/api/v1/local/bootstrap',headers:{...base,'x-csrf-token':csrf},payload})).statusCode,403);
  const result=await app.inject({method:'POST',url:'/api/v1/local/bootstrap',headers:{...base,cookie,'x-csrf-token':csrf},payload});
  assert.equal(result.statusCode,201);
  assert.equal(result.json().data.owner_id,store.identity.owner_id);
  assert.match(String(result.headers['set-cookie']),/HttpOnly/);
  assert.match(String(result.headers['set-cookie']),/SameSite=Strict/);
  assert.ok(!String(result.headers['set-cookie']).includes('Secure'));
  assert.ok(!result.body.includes(pairingCode));
  const authCookie=cookieOf(result);
  const info=await app.inject({url:'/api/v1/local/app',headers:{...base,cookie:authCookie}});
  assert.equal(info.statusCode,200);assert.equal(info.json().data.storage,'sqlite');assert.equal(info.json().data.locale,'zh-CN');
  assert.equal(info.json().data.capabilities.start_turn,false);
  const next=await app.inject({url:'/api/v1/auth/csrf',headers:base});
  assert.equal((await app.inject({method:'POST',url:'/api/v1/local/bootstrap',headers:{...base,cookie:cookieOf(next),'x-csrf-token':next.json().data.csrf_token},payload})).statusCode,401);
});

test('rejects forged Host, remote IP, foreign or missing write Origin and expired pairing',async t=>{
  let now=Date.now();const store=openStore(':memory:');const app=buildLocalApp({store,pairingCode,testPort:3210,clock:()=>now});
  t.after(async()=>{await app.close();store.close();});
  assert.equal((await app.inject({url:'/api/v1/auth/csrf',headers:{host:'evil.test'}})).statusCode,403);
  assert.equal((await app.inject({url:'/api/v1/auth/csrf',headers:base,remoteAddress:'192.168.1.4'})).statusCode,403);
  assert.equal((await app.inject({url:'/api/v1/auth/csrf',headers:{...base,origin:'https://evil.test'}})).statusCode,403);
  const nonce=await app.inject({url:'/api/v1/auth/csrf',headers:base});
  const headers={host:base.host,cookie:cookieOf(nonce),'x-csrf-token':nonce.json().data.csrf_token};
  assert.equal((await app.inject({method:'POST',url:'/api/v1/local/bootstrap',headers,payload:{pairing_code:pairingCode,locale:'en'}})).statusCode,403);
  now+=6*60*1000;
  const expired=await app.inject({method:'POST',url:'/api/v1/local/bootstrap',headers:{...headers,origin},payload:{pairing_code:pairingCode,locale:'en'}});
  assert.equal(expired.statusCode,401);assert.equal(expired.json().error.code,'PAIRING_EXPIRED');
});

test('sessions survive app restart, expire after seven idle days and revoke before conditional read',async t=>{
  let now=Date.now();const store=openStore(':memory:');let app=buildLocalApp({store,pairingCode,testPort:3210,clock:()=>now});
  t.after(async()=>{await app.close();store.close();});
  const nonce=await app.inject({url:'/api/v1/auth/csrf',headers:base});
  const auth=await app.inject({method:'POST',url:'/api/v1/local/bootstrap',headers:{...base,cookie:cookieOf(nonce),'x-csrf-token':nonce.json().data.csrf_token},payload:{pairing_code:pairingCode,locale:'en'}});
  const cookie=cookieOf(auth);
  await app.close();app=buildLocalApp({store,pairingCode:'b'.repeat(64),testPort:3210,clock:()=>now});
  assert.equal((await app.inject({url:'/api/v1/local/app',headers:{...base,cookie}})).statusCode,200);
  store.db.exec('UPDATE owner_sessions SET revoked=1');
  assert.equal((await app.inject({url:'/api/v1/local/app',headers:{...base,cookie,'if-none-match':'*'}})).statusCode,401);
  store.db.exec('UPDATE owner_sessions SET revoked=0');now+=7*24*60*60*1000+1;
  assert.equal((await app.inject({url:'/api/v1/local/app',headers:{...base,cookie}})).statusCode,401);
  store.db.prepare('UPDATE owner_sessions SET created_at=?,last_seen_at=?').run(now-30*24*60*60*1000-1,now);
  assert.equal((await app.inject({url:'/api/v1/local/app',headers:{...base,cookie}})).statusCode,401,'absolute expiry applies even with recent activity');
});

export {base,origin,pairingCode,cookieOf};

test('local app conditional reads authenticate first and etag tracks locale changes',async t=>{
  const store=openStore(':memory:');let app=buildLocalApp({store,pairingCode,testPort:3210});
  t.after(async()=>{await app.close();store.close();});
  const nonce=await app.inject({url:'/api/v1/auth/csrf',headers:base});
  const auth=await app.inject({method:'POST',url:'/api/v1/local/bootstrap',headers:{...base,cookie:cookieOf(nonce),'x-csrf-token':nonce.json().data.csrf_token},payload:{pairing_code:pairingCode,locale:'en'}});
  const headers={...base,cookie:cookieOf(auth)};
  const initial=await app.inject({url:'/api/v1/local/app',headers});
  assert.equal((await app.inject({url:'/api/v1/local/app',headers:{...headers,'if-none-match':String(initial.headers.etag)}})).statusCode,304);
  store.db.prepare('UPDATE local_identity SET locale=?').run('zh-CN');
  const changed=await app.inject({url:'/api/v1/local/app',headers:{...headers,'if-none-match':String(initial.headers.etag)}});
  assert.equal(changed.statusCode,200);assert.notEqual(changed.headers.etag,initial.headers.etag);
});

test('logout revokes the actual owner cookie across app restart',async t=>{
  const store=openStore(':memory:');let app=buildLocalApp({store,pairingCode,testPort:3210});
  t.after(async()=>{await app.close();store.close();});
  const nonce=await app.inject({url:'/api/v1/auth/csrf',headers:base});
  const auth=await app.inject({method:'POST',url:'/api/v1/local/bootstrap',headers:{...base,cookie:cookieOf(nonce),'x-csrf-token':nonce.json().data.csrf_token},payload:{pairing_code:pairingCode,locale:'en'}});
  const headers={...base,cookie:cookieOf(auth),'x-csrf-token':auth.json().data.csrf_token};
  const logout=await app.inject({method:'POST',url:'/api/v1/auth/logout',headers});
  assert.equal(logout.statusCode,200);assert.equal(logout.json().data.accepted,true);assert.match(String(logout.headers['set-cookie']),/Max-Age=0/);
  await app.close();app=buildLocalApp({store,pairingCode:'f'.repeat(64),testPort:3210});
  assert.equal((await app.inject({url:'/api/v1/local/app',headers})).statusCode,401);
});
