import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readConfig } from '../src/config.ts';
import { isAbsolute } from 'node:path';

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
