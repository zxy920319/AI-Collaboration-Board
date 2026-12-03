import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import Fastify from 'fastify';
import {registerWeb} from '../src/local/web.ts';

test('production shell and project deep links are public static assets on strict loopback origin, never arbitrary file reads',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'acb-web-'));
  writeFileSync(join(dir,'index.html'),'<!doctype html><title>Projects</title>');
  writeFileSync(join(dir,'app.js'),'export const production=true;');
  const app=Fastify();registerWeb(app,dir,3210);
  t.after(async()=>{await app.close();assert.ok(dir.startsWith(join(tmpdir(),'acb-web-')));rmSync(dir,{recursive:true,force:true});});
  for(const url of ['/','/projects/12b1e06a-1e1b-4172-9dd4-2b0ea43bc7f4']) {
    const r=await app.inject({url,headers:{host:'127.0.0.1:3210'}});assert.equal(r.statusCode,200);assert.match(r.headers['content-security-policy']!,/default-src 'self'/);
  }
  assert.equal((await app.inject({url:'/app.js',headers:{host:'evil.test'}})).statusCode,403);
  assert.equal((await app.inject({url:'/app.js',headers:{host:'127.0.0.1:3210',origin:'https://evil.test'}})).statusCode,403);
  assert.equal((await app.inject({url:'/package.json',headers:{host:'127.0.0.1:3210'}})).statusCode,404);
  assert.equal((await app.inject({url:'/assets/%2e%2e/%2e%2e/.env',headers:{host:'127.0.0.1:3210'}})).statusCode,404);
});
