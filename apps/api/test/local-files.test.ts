import assert from 'node:assert/strict';
import { mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openStore } from '../src/local/store.ts';
import { grantDirectory,readGrantedFile,revokeDirectory } from '../src/local/files.ts';
import { readNativeFile } from '../src/local/native-file.ts';

test('native directory grants reject traversal, symlink escape, oversized files and revoked grants',{skip:process.platform!=='win32'},t=>{
  const dir=mkdtempSync(join(tmpdir(),'acb-path-'));const root=join(dir,'allowed');const outside=join(dir,'outside');
  const store=openStore(':memory:');t.after(()=>{store.close();assert.ok(dir.startsWith(join(tmpdir(),'acb-path-')));rmSync(dir,{recursive:true,force:true});});
  mkdirSync(root);mkdirSync(outside);writeFileSync(join(root,'ok.txt'),'allowed');writeFileSync(join(outside,'secret.txt'),'must not leak');
  symlinkSync(outside,join(root,'escape'),process.platform==='win32'?'junction':'dir');
  const grant=grantDirectory(store,root);
  assert.equal(readGrantedFile(store,grant,'ok.txt').toString(),'allowed');
  assert.throws(()=>readNativeFile(root,join(root,'escape','secret.txt'),1024),/DIRECTORY_DENIED/,'opened OS handle must resolve inside root');
  for(const path of ['../outside/secret.txt','escape/secret.txt',join(outside,'secret.txt'),'C:\\Windows\\win.ini'])
    assert.throws(()=>readGrantedFile(store,grant,path),/DIRECTORY_DENIED/);
  assert.throws(()=>readGrantedFile(store,grant,'ok.txt',2),/PAYLOAD_TOO_LARGE/);
  revokeDirectory(store,grant);assert.throws(()=>readGrantedFile(store,grant,'ok.txt'),/DIRECTORY_DENIED/);
});
