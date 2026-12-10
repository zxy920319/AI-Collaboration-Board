import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright-core';
import {startRuntime,browserExecutable} from '../runtime.mjs';
import {attachNativeBrowser} from '../native-browser.mjs';

test('ordinary browser native drafts and backup channel survive browser closure and reject revoked owner',{timeout:60000},async t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-native-browser-'));let runtime,native,browser;
 t.after(async()=>{await browser?.close();await native?.close();await runtime?.stop();assert.equal(dirname(resolve(root)),resolve(tmpdir()));rmSync(root,{recursive:true,force:true});});
 runtime=await startRuntime({dataDirectory:root,background:true});native=await attachNativeBrowser(runtime,{dataDirectory:root,chooseExportFile:async()=>join(root,'chosen-export.json'),chooseBackupFile:async()=>join(root,'chosen-backup.acb')});
 browser=await chromium.launch({executablePath:browserExecutable(),headless:true});let context=await browser.newContext(),page=await context.newPage();page.setDefaultTimeout(15000);
 await page.goto(runtime.origin+'/');await page.waitForFunction(()=>typeof window.__acbReadDrafts==='function');
 const key='acb:draft:v1:new-project',raw=JSON.stringify({name:'Owned browser draft'});
 await page.evaluate(async({key,raw})=>{await window.__acbPersistDraft(key,raw);},{key,raw});
 assert.equal((await page.evaluate(()=>window.__acbReadDrafts())).drafts[key],raw);
 assert.ok(Array.isArray((await page.evaluate(()=>window.__acbBackup({action:'list'}))).recoveries));

 const exported=await page.evaluate(()=>window.__acbExportFile('/workspace/export'));assert.equal(exported.saved,true);assert.equal(JSON.parse(readFileSync(join(root,'chosen-export.json'),'utf8')).schema_version,2);
 const backup=await page.evaluate(()=>window.__acbBackup({action:'create',password:'isolated test backup passphrase'}));assert.ok(backup);
 const restored=await page.evaluate(()=>window.__acbBackup({action:'restore',password:'isolated test backup passphrase'}));assert.ok(restored);
 assert.equal((await page.evaluate(()=>window.__acbBackup({action:'list'}))).recoveries.length,1);
 await context.close();assert.equal(runtime.child.exitCode,null);
 context=await browser.newContext();page=await context.newPage();page.setDefaultTimeout(15000);await page.goto(runtime.origin+'/');await page.waitForFunction(()=>typeof window.__acbReadDrafts==='function');
 assert.equal((await page.evaluate(()=>window.__acbReadDrafts())).drafts[key],raw);
 const result=await page.evaluate(async()=>{const csrf=(await(await fetch('/api/v1/auth/csrf')).json()).data.csrf_token;const r=await fetch('/api/v1/auth/logout',{method:'POST',headers:{'x-csrf-token':csrf,'idempotency-key':crypto.randomUUID()}});return r.status;});
 assert.ok([200,204].includes(result),String(result));
 await assert.rejects(page.evaluate(()=>window.__acbReadDrafts()));assert.equal(runtime.child.exitCode,null);
});
