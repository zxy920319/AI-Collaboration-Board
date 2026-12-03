import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {startRuntime, openWorkbench} from '../../apps/desktop/runtime.mjs';
import {openStore} from '../../apps/api/dist/local/store.js';
import {grantDirectory} from '../../apps/api/dist/local/files.js';

const prefix = resolve('tmp/attention-processing-');
const root = await mkdtemp(prefix);
const dataDirectory = join(root, 'data');
const evidence = join(import.meta.dirname, 'evidence');
await mkdir(evidence, {recursive: true});
let runtime, workbench, page;
const results = [], errors = [], external = [];
const pass = (scenario, observed) => {
  results.push({scenario, observed, status: 'pass'});
  console.log('PASS ' + scenario);
};
async function read(path) {
  const response = await workbench.context.request.get(runtime.origin + '/api/v1' + path);
  assert.equal(response.status(), 200, await response.text());
  return (await response.json()).data;
}
async function write(method, path, data, etag) {
  const csrf = (await read('/auth/csrf')).csrf_token;
  const response = await workbench.context.request.fetch(runtime.origin + '/api/v1' + path, {
    method, data, headers: {Origin: runtime.origin, 'X-CSRF-Token': csrf,
      'Idempotency-Key': crypto.randomUUID(), ...(etag ? {'If-Match': etag} : {})},
  });
  assert.ok(response.ok(), await response.text());
  return (await response.json()).data;
}
async function pendingDraft(body) {
  return page.evaluate(async body => {
    for (const [key, raw] of Object.entries((await window.__acbReadDrafts()).drafts)) {
      let saved;
      try { saved = JSON.parse(raw); } catch { continue; }
      if (saved.pending?.stage === 'save' && JSON.parse(saved.pending.operation.body).body === body)
        return {key, operation: saved.pending.operation};
    }
    return null;
  }, body);
}
try {
  runtime = await startRuntime({dataDirectory});
  workbench = await openWorkbench(runtime, {dataDirectory, profileDirectory: join(root, 'browser'),
    headless: true, viewport: {width: 390, height: 844}});
  page = workbench.page;
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {if (new URL(request.url()).origin !== runtime.origin) external.push(request.url());});
  const project = await write('POST', '/projects', {name: '手机直接处理证据', key: 'DIRECT', default_ticket_type: 'general'});
  let instruction = await read('/projects/' + project.id + '/instruction');
  instruction = await write('PATCH', '/projects/' + project.id + '/instruction', {body: 'Explicit local-only requirements'}, instruction.etag);
  await write('POST', '/projects/' + project.id + '/instruction/publish', {change_note: 'v1'}, instruction.etag);
  async function card(title, parent = null) {
    let task = await write('POST', '/projects/' + project.id + '/tickets', {
      title, type: 'general', parent_ticket_id: parent,
      definition: {description: title, scope: [], out_of_scope: [], acceptance: [{id: 'AC', text: 'Proof', required: true}],
        spec_ids: [], depends_on_ids: [], resource_scopes: []}, completion_gate: 'work_completed', priority: 'P2',
    });
    return write('POST', '/tickets/' + task.id + '/transition', {action: 'prepare'}, task.etag);
  }
  const parent = await card('Ancestor'), child = await card('Nested task', parent.id), leaf = await card('Actual problem', child.id);
  const taskBefore = await read('/tickets/' + leaf.id);
  const base = '/projects/' + project.id;
  const taskPath = '/tickets/' + leaf.id;
  const sourceDirectory = join(root, 'owned-sources');
  await mkdir(sourceDirectory);
  const store = openStore(join(dataDirectory, 'board.sqlite'));
  let grant;
  try {grant = grantDirectory(store, sourceDirectory);} finally {store.close();}
  const reference = await write('POST', base + '/references', {title: '缺失的原始来源', kind: 'file',
    locator: 'not-present.txt', attachment_id: null, provenance: 'Owned temporary source fixture',
    access_condition: 'Explicit metadata inspection only', language: 'und', ticket_ids: [leaf.id],
    local_source: {directory_grant_id: grant, relative_path: 'not-present.txt'}});
  await page.goto(runtime.origin + base + '?section=references&ref=' + reference.id);
  await page.getByRole('button', {name: '检查本地来源', exact: true}).click();
  await page.locator('[data-reference-status]').filter({hasText: '源文件缺失'}).waitFor();
  const observed = await read('/references/' + reference.id);
  assert.equal(observed.availability, 'missing');
  const sourceScope = base + '?attention=true&attention_reason=missing_resource&mobile_column=done';
  await page.goto(runtime.origin + sourceScope);
  await page.locator('[data-attention-total]').filter({hasText: '1 张任务'}).waitFor();
  const sourceLink = page.locator('[data-attention-ticket="' + leaf.id + '"] a[data-attention-link]')
    .filter({hasText: '核对原始来源'});
  await sourceLink.click();
  await page.locator('#ref-title').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('ref'), reference.id);
  assert.equal(await page.locator('#ref-title').inputValue(), reference.title);
  assert.ok((await page.locator('[data-reference-observation]').textContent()).includes('源文件缺失'));
  await page.getByRole('link', {name: '← 返回关注筛选与原位置', exact: true}).click();
  await page.locator('[data-attention-total]').filter({hasText: '1 张任务'}).waitFor();
  assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, sourceScope);
  assert.deepEqual(await read('/references/' + reference.id), observed);
  pass('390px nested missing source opens the exact original reference and returns to the selected scope',
    'Actual native grant and explicit missing-file inspection; direct read-only navigation preserves Done and reason filter.');

  await write('POST', taskPath + '/decisions', {body: 'Initial undelivered decision', session_id: null,
    expected_assignment_epoch: leaf.assignment_epoch}, leaf.etag);
  const decisionScope = base + '?attention=true&attention_reason=decision&mobile_column=done';
  async function openDecision(hasPending = false) {
    await page.locator('[data-attention-ticket="' + leaf.id + '"] a[data-attention-link]')
      .filter({hasText: '直接处理原会话'}).click();
    await page.locator('#decision-text').waitFor();
    if (hasPending) await page.getByRole('button', {name: '核对原请求结果', exact: true}).waitFor();
    else await page.waitForFunction(() => !document.querySelector('.decision-form button')?.disabled);
  }
  await page.goto(runtime.origin + decisionScope);
  await openDecision();
  const commandURL = '**/api/v1' + taskPath + '/decisions';
  let loseOnce = true;
  const submissions = [];
  await page.route(commandURL, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    submissions.push({key: route.request().headers()['idempotency-key'], body: route.request().postData()});
    const response = await route.fetch();
    if (loseOnce) {
      loseOnce = false;
      assert.equal(response.status(), 201);
      await route.abort('failed');
    } else await route.fulfill({response});
  });
  const exact = '\n手机原请求：网络响应丢失后仍保留原文与键';
  await page.locator('#decision-text').fill(exact);
  await page.getByRole('button', {name: '仅保存决定', exact: true}).click();
  await page.getByRole('button', {name: '核对原请求结果', exact: true}).waitFor();
  const pending = await pendingDraft(exact);
  assert.ok(pending);
  assert.equal((await read(taskPath + '/decisions')).length, 2);
  await page.getByRole('link', {name: '← 返回关注筛选与原位置', exact: true}).click();
  await page.locator('[data-attention-total]').filter({hasText: '1 张任务'}).waitFor();
  assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, decisionScope);
  await openDecision(true);
  assert.deepEqual(await pendingDraft(exact), pending);
  assert.equal(await page.locator('#decision-text').inputValue(), exact);
  assert.equal(submissions.length, 1, 'returning must not automatically replay an unresolved request');
  await page.getByRole('button', {name: '核对原请求结果', exact: true}).click();
  await page.locator('[data-decision-status]').filter({hasText: '决定已保存，尚未送达'}).waitFor();
  assert.equal(submissions.length, 2);
  assert.deepEqual(submissions[1], submissions[0]);
  assert.equal((await read(taskPath + '/decisions')).length, 2);
  pass('390px response-loss navigation preserves the exact original pending command until explicit replay',
    'Real SQLite commit before response abort; same native draft lease, body and idempotency key after direct return; exactly one saved version.');
  await page.unroute(commandURL);

  let release, committed;
  const hold = new Promise(resolve => {release = resolve;});
  const arrived = new Promise(resolve => {committed = resolve;});
  let inFlight;
  await page.route(commandURL, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const response = await route.fetch();
    inFlight = {key: route.request().headers()['idempotency-key'], body: route.request().postData()};
    committed();
    await hold;
    await route.fulfill({response});
  });
  const delayedText = '原请求处理中离开页面';
  await page.locator('#decision-text').fill(delayedText);
  await page.getByRole('button', {name: '仅保存决定', exact: true}).click();
  await Promise.race([arrived, new Promise((_, reject) => setTimeout(() => reject(Error('COMMIT_NOT_OBSERVED')), 10000))]);
  const delayedPending = await pendingDraft(delayedText);
  assert.ok(delayedPending);
  await page.getByRole('link', {name: '← 返回关注筛选与原位置', exact: true}).click();
  await page.locator('[data-attention-total]').filter({hasText: '1 张任务'}).waitFor();
  release();
  await page.unrouteAll({behavior: 'wait'});
  await openDecision(true);
  assert.deepEqual(await pendingDraft(delayedText), delayedPending);
  assert.equal((await read(taskPath + '/decisions')).length, 3);
  const replay = page.waitForRequest(request => request.method() === 'POST' && request.url() === runtime.origin + '/api/v1' + taskPath + '/decisions');
  await page.getByRole('button', {name: '核对原请求结果', exact: true}).click();
  const request = await replay;
  assert.deepEqual({key: request.headers()['idempotency-key'], body: request.postData()}, inFlight);
  await page.locator('[data-decision-status]').filter({hasText: '决定已保存，尚未送达'}).waitFor();
  assert.equal((await read(taskPath + '/decisions')).length, 3);
  assert.deepEqual(await read('/tickets/' + leaf.id), taskBefore);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const inspected = openStore(join(dataDirectory, 'board.sqlite'));
  try {assert.equal(inspected.db.prepare("SELECT count(*) n FROM provider_effects WHERE kind='send'").get().n, 0);} finally {inspected.close();}
  pass('late completion after leaving the conversation cannot clear the retained original command',
    'Response held after actual commit; return retains original operation; explicit replay produces no duplicate, no task change and zero native sends.');
  await page.screenshot({path: join(evidence, 'processing-mobile.png'), fullPage: true});
} catch (error) {
  results.push({scenario: 'direct-processing acceptance', status: 'fail', observed: error.message});
  throw error;
} finally {
  await workbench?.context.close().catch(() => {});
  await runtime?.stop();
  await writeFile(join(evidence, 'processing-results.json'), JSON.stringify({date: '2026-12-03',
    evidence_kind: 'actual local API/SQLite/native drafts/Edge390px; controlled HTTP response loss and delay; no provider login/model invocation',
    results}, null, 2));
  assert.ok(root.startsWith(prefix));
  await rm(root, {recursive: true, force: true, maxRetries: 10, retryDelay: 100});
}
