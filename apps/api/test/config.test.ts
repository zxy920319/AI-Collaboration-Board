import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readConfig } from '../src/config.ts';

test('configuration binds to loopback by default', () => {
  assert.deepEqual(readConfig({}), { host: '127.0.0.1', port: 3000 });
});

test('invalid ports are rejected before listening', () => {
  for (const port of ['0', '-1', '65536', 'abc', '1.5', '']) {
    assert.throws(() => readConfig({ PORT: port }), /PORT/);
  }
});

test('only PostgreSQL database URLs are accepted', () => {
  for (const url of ['garbage', 'https://example.com/db', 'file:///tmp/db']) {
    assert.throws(() => readConfig({ DATABASE_URL: url }), /DATABASE_URL/);
  }
  assert.equal(readConfig({ DATABASE_URL: 'postgresql://user:pass@localhost/db' }).databaseUrl, 'postgresql://user:pass@localhost/db');
});
