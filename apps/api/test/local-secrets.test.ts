import {once} from 'node:events';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {spawn,execFileSync} from 'node:child_process';
import { SecretVault,secureDataDirectory } from '../src/local/secrets.ts';

test('Windows native store encrypts provider secret for CurrentUser and rejects path keys',{skip:process.platform!=='win32'},t=>{
  const dir=mkdtempSync(join(tmpdir(),'acb-vault-'));
  t.after(()=>{assert.ok(dir.startsWith(join(tmpdir(),'acb-vault-')));rmSync(dir,{recursive:true,force:true});});
  secureDataDirectory(dir);
  const vault=new SecretVault(dir);const secret='test-provider-secret-only-for-encryption';
  vault.set('codex',secret);
  assert.equal(vault.get('codex'),secret);
  assert.ok(!readFileSync(join(dir,'secrets','codex.dpapi')).includes(Buffer.from(secret)));
  assert.throws(()=>vault.set('../outside',secret),/INVALID_SECRET_KEY/);
  execFileSync('icacls.exe',[dir,'/grant','*S-1-1-0:(OI)(CI)F'],{windowsHide:true,stdio:'pipe'});
  execFileSync('icacls.exe',[join(dir,'secrets','codex.dpapi'),'/grant','*S-1-1-0:F'],{windowsHide:true,stdio:'pipe'});
  secureDataDirectory(dir);
  const permissions=[dir,join(dir,'secrets','codex.dpapi')].map(path=>execFileSync('icacls.exe',[path],{encoding:'utf8',windowsHide:true})).join('\n');
  assert.ok(!/Everyone|S-1-1-0/i.test(permissions),'explicit third-party ACE must not survive restart');
});

test('concurrent first launches load one atomically published encrypted HMAC key',{skip:process.platform!=='win32'},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'acb-vault-race-'));t.after(()=>{assert.ok(dir.startsWith(join(tmpdir(),'acb-vault-race-')));rmSync(dir,{recursive:true,force:true});});secureDataDirectory(dir);
 const moduleUrl=new URL('../src/local/secrets.ts',import.meta.url).href;
 const code=`import {SecretVault} from ${JSON.stringify(moduleUrl)};import {randomBytes,createHash} from 'node:crypto';process.send('ready');process.once('message',()=>{try{const value=new SecretVault(process.argv[1]).getOrCreate('token-pepper',()=>randomBytes(32).toString('hex'));process.send(createHash('sha256').update(value).digest('hex'));process.disconnect();}catch{process.exit(1);}});`;
 const children=[0,1].map(()=>spawn(process.execPath,['--experimental-strip-types','--input-type=module','-e',code,dir],{windowsHide:true,stdio:['ignore','ignore','pipe','ipc']}));t.after(()=>{for(const child of children)if(child.exitCode===null)child.kill();});
 const exits=children.map(child=>once(child,'exit'));await Promise.all(children.map(child=>once(child,'message')));
 const replies=children.map((child,index)=>Promise.race([once(child,'message'),exits[index]!.then(()=>{throw new Error('SECRET_INITIALIZATION_WORKER_FAILED');})]));for(const child of children)child.send('go');
 const values=await Promise.all(replies);assert.equal(values[0]![0],values[1]![0]);assert.match(String(values[0]![0]),/^[a-f0-9]{64}$/);
 assert.equal(createHash('sha256').update(new SecretVault(dir).get('token-pepper')).digest('hex'),values[0]![0]);for(const exit of await Promise.all(exits))assert.equal(exit[0],0);
});
