import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {localFixture} from './local-fixture.ts';

const fixture = JSON.parse(readFileSync(new URL('../../../api/compat/project-update.json', import.meta.url), 'utf8'));

test('legacy project update fixture preserves conditional write and replay effects', async t => {
  const local = await localFixture(t);
  const created = await local.write('POST', '/projects', {name:fixture.initialName,key:'PARITY',default_ticket_type:'general'});
  assert.equal(created.statusCode, 201, created.body);
  const initial = created.json().data;
  const path = '/projects/' + initial.id;
  const keys = new Map<string,string>();
  let current = initial;
  for (const step of fixture.scenarios) {
    if (!keys.has(step.key)) keys.set(step.key, randomUUID());
    const headers = {...local.headers,
      ...(step.etag !== 'none' ? {'if-match':step.etag === 'initial' ? initial.etag : current.etag} : {}),
      ...(step.key !== 'none' ? {'idempotency-key':keys.get(step.key)!} : {})
    };
    const response = await local.app.inject({method:'PATCH',url:'/api/v1'+path,headers,payload:{name:step.nameValue}});
    assert.equal(response.statusCode, step.status, step.name+': '+response.body);
    const payload = response.json();
    assert.ok(payload.meta.request_id);
    const expected = JSON.stringify(step.envelope)
      .replaceAll('<request>', payload.meta.request_id)
      .replaceAll('<project>', initial.id)
      .replaceAll('<workspace>', initial.workspace_id)
      .replaceAll('<created>', initial.created_at);
    assert.deepEqual(payload, JSON.parse(expected), step.name);
    if (step.code) {
      assert.equal(payload.error.code, step.code, step.name);
      assert.equal(payload.error.retryable, false, step.name);
    } else {
      assert.equal(Boolean(payload.meta.replayed), step.replayed, step.name);
      assert.equal(response.headers.etag, payload.data.etag, step.name);
      assert.equal(payload.data.name, step.persistedName, step.name);
      if (step.replayed) assert.equal(payload.data.etag, current.etag, step.name);
    }
    const reread = (await local.read(path)).json().data;
    assert.equal(reread.name, step.persistedName, step.name);
    if (step.code || step.replayed) assert.equal(reread.etag, current.etag, step.name);
    current = reread;
  }
});
