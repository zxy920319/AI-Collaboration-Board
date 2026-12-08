import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readConfig } from '../src/config.ts';
import { isAbsolute } from 'node:path';
import {join} from 'node:path';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {agentDirectory} from '@witchup/native-runtime/paths';

test('configuration binds to loopback by default', () => {
  const config=readConfig({});
  assert.equal(config.host,'127.0.0.1');assert.equal(config.port,0);assert.ok(isAbsolute(config.dataDirectory));
  for(const host of ['0.0.0.0','192.168.1.1','localhost','::']) assert.throws(()=>readConfig({HOST:host}),/HOST/);
});

test('invalid ports are rejected before listening', () => {
  for (const port of ['-1', '65536', 'abc', '1.5', '']) {
    assert.throws(() => readConfig({ PORT: port }), /PORT/);
  }
});

test('external database configuration is explicitly rejected by local SQLite startup', () => {
  for (const url of ['garbage', 'https://example.com/db', 'file:///tmp/db','postgresql://user:pass@localhost/db']) {
    assert.throws(() => readConfig({ DATABASE_URL: url }), /DATABASE_URL/);
  }
});

test('witchup uses its new data location for fresh installs and keeps existing owned data in place',t=>{
  const root=mkdtempSync(join(tmpdir(),'witchup-paths-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const env={LOCALAPPDATA:root};
  assert.equal(readConfig(env).dataDirectory,join(root,'witchup','data'));
  const legacy=join(root,'AI-Collaboration-Board');
  mkdirSync(join(legacy,'data'),{recursive:true});
  // An unrelated legacy directory is not selected.
  assert.equal(readConfig(env).dataDirectory,join(root,'witchup','data'));
  writeFileSync(join(legacy,'data','.acb-data'),'AI-Collaboration-Board local data\n');
  assert.equal(readConfig(env).dataDirectory,join(legacy,'data'));
  assert.equal(agentDirectory(env),join(legacy,'agent'));
  mkdirSync(join(root,'witchup'));
  assert.equal(readConfig(env).dataDirectory,join(root,'witchup','data'));
});

test('witchup environment names take precedence and old directory overrides remain supported',()=>{
  const old=join(tmpdir(),'witchup-legacy-override'),current=join(tmpdir(),'witchup-current-override');
  assert.equal(readConfig({ACB_DATA_DIR:old}).dataDirectory,old);
  assert.equal(readConfig({ACB_DATA_DIR:old,WITCHUP_DATA_DIR:current}).dataDirectory,current);
  assert.equal(agentDirectory({ACB_AGENT_DIR:old}),old);
  assert.equal(agentDirectory({ACB_AGENT_DIR:old,WITCHUP_AGENT_DIR:current}),current);
});

test('existing CLI profiles remain discoverable when business data uses a custom location',t=>{
  const root=mkdtempSync(join(tmpdir(),'witchup-profile-paths-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const legacy=join(root,'AI-Collaboration-Board','agent');
  mkdirSync(legacy,{recursive:true});
  const env={LOCALAPPDATA:root,WITCHUP_DATA_DIR:join(root,'custom-data')};
  assert.equal(agentDirectory(env),legacy);
  mkdirSync(join(root,'witchup','data'),{recursive:true});
  assert.equal(agentDirectory(env),legacy);
  mkdirSync(join(root,'witchup','agent'));
  assert.equal(agentDirectory(env),join(root,'witchup','agent'));
});
