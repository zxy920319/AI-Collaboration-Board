import assert from 'node:assert/strict';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {startRuntime,openWorkbench} from '../../apps/desktop/runtime.mjs';
const directory=await mkdtemp(join(tmpdir(),'acb-background-remaining-'));
let runtime,workbench;
const report={date:'2026-12-07',checks:[],provider_invoked:false};
try{
 runtime=await startRuntime({dataDirectory:directory});workbench=await openWorkbench(runtime,{dataDirectory:directory,headless:true});const page=workbench.page;
 await page.waitForSelector('#main');
 const project=await page.evaluate(async()=>{
  const nonce=(await (await fetch('/api/v1/auth/csrf')).json()).data.csrf_token;
  const result=await fetch('/api/v1/projects',{method:'POST',headers:{'content-type':'application/json','x-csrf-token':nonce,'idempotency-key':crypto.randomUUID()},body:JSON.stringify({name:'Cross window cover',key:'COVER',default_ticket_type:'general'})});
  if(!result.ok)throw Error(await result.text());return (await result.json()).data;
 });
 await page.goto(runtime.origin+'/');await page.waitForSelector('[data-project="'+project.id+'"]');
 const changed=await page.evaluate(async id=>{
  const nonce=(await (await fetch('/api/v1/auth/csrf')).json()).data.csrf_token;
  const original=(await (await fetch('/api/v1/projects/'+id)).json()).data;
  const photo=(await (await fetch('/api/v1/projects/'+id+'/background-options')).json()).data.photos.find(p=>p.id==='tekapo');
  const result=await fetch('/api/v1/projects/'+id,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':nonce,'idempotency-key':crypto.randomUUID(),'if-match':original.etag},body:JSON.stringify({background:{kind:'bundled_photo',asset_id:'tekapo',color:null,shade_percent:22,photographer:photo.photographer,source_url:photo.source_url}})});
  return {status:result.status,body:await result.json()};
 },project.id);
 assert.equal(changed.status,200,JSON.stringify(changed.body));
 await page.locator('[data-project="'+project.id+'"]').focus();
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await page.waitForFunction(id=>document.querySelector('[data-project="'+id+'"] .background-cover-image')?.src.includes('tekapo'),project.id,{timeout:4000});
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset.project),project.id);
 report.checks.push('visibility return refreshes changed home cover without replacing the focused card');
 const offlineText=await page.evaluate(async()=>{const {t}=await import('/locale.js');return t('connection.offline');});
 const onlineText=await page.evaluate(async()=>{const {t}=await import('/locale.js');return t('connection.connected');});
 const oldCover=await page.locator('[data-project="'+project.id+'"] .background-cover-image').getAttribute('src');
 await page.route('**/api/v1/projects?limit=100',route=>route.fulfill({status:503,json:{error:{code:'SERVICE_UNAVAILABLE'}}}));
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await page.waitForFunction(text=>document.querySelector('#connection')?.textContent===text,offlineText,{timeout:4000});
 assert.equal(await page.locator('[data-project="'+project.id+'"] .background-cover-image').getAttribute('src'),oldCover);
 await page.unroute('**/api/v1/projects?limit=100');await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await page.waitForFunction(text=>document.querySelector('#connection')?.textContent===text,onlineText,{timeout:4000});
 report.checks.push('home refresh failure reports stale connection while preserving cover and successful retry restores status');

 await page.goto(runtime.origin+'/projects/'+project.id);
 await page.waitForSelector('[data-background-copy-source]');
 await workbench.context.grantPermissions(['clipboard-read','clipboard-write'],{origin:runtime.origin});
 const source=await page.locator('[data-background-copy-source]').getAttribute('data-background-copy-source');
 await page.locator('[data-background-copy-source]').click();
 await page.waitForFunction(()=>document.querySelector('[data-background-credit-status]')?.textContent.length>0);
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),source);
 report.checks.push('source credit copies its exact original URL inside the restricted workbench');report.result='pass';
}finally{
 await workbench?.context.close();await runtime?.stop();
 await writeFile('experiments/dev-31/evidence/remaining-ui-2026-12-07.json',JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify(report));
