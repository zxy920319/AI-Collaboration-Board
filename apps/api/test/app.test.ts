import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app.ts';

test('liveness does not depend on database readiness', async (t) => {
  const app = buildApp();
  t.after(() => app.close());
  const response = await app.inject('/health/live');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok' });
});

test('missing database configuration is not ready', async (t) => {
  const app = buildApp();
  t.after(() => app.close());
  const response = await app.inject('/health/ready');
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { status: 'not_ready' });
});

test('successful persistence probe is ready', async (t) => {
  let probes = 0;
  const app = buildApp({ checkDatabase: async () => { probes++; } });
  t.after(() => app.close());
  const response = await app.inject('/health/ready');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ready' });
  assert.equal(probes, 1);
});

test('database failure is unavailable and does not expose credentials', async (t) => {
  const app = buildApp({ checkDatabase: async () => { throw new Error('postgresql://private:secret@host/db'); } });
  t.after(() => app.close());
  const response = await app.inject('/health/ready');
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { status: 'not_ready' });
  assert.ok(!response.body.includes('secret'));
});

test('foundation does not expose draft business endpoints', async (t) => {
  const app = buildApp();
  t.after(() => app.close());
  for (const url of ['/api/projects', '/api/tickets', '/api/context']) {
    assert.equal((await app.inject(url)).statusCode, 404);
  }
});
