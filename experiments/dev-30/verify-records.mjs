import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {startRuntime,openWorkbench} from '../../apps/desktop/runtime.mjs';
import {openStore} from '../../apps/api/dist/local/store.js';

const prefix=resolve('tmp/retro-records-'),root=await mkdtemp(prefix),dataDirectory=join(root,'data'),profileDirectory=join(root,'browser');
const evidence=join(import.meta.dirname,'evidence');await mkdir(evidence,{recursive:true});
let runtime,workbench,page;const results=[],errors=[];
function pass(scenario,observed){results.push({scenario,observed,status:'pass'});console.log('PASS '+scenario);}
async function read(path){const r=await workbench.context.request.get(runtime.origin+'/api/v1'+path);assert.equal(r.status(),200,await r.text());return (await r.json()).data;}
async function write(method,path,data,etag){const csrf=(await read('/auth/csrf')).csrf_token,r=await workbench.context.request.fetch(runtime.origin+'/api/v1'+path,{method,headers:{Origin:runtime.origin,'X-CSRF-Token':csrf,'Idempotency-Key':crypto.randomUUID(),...(etag?{'If-Match':etag}:{})},data});assert.ok(r.ok(),await r.text());return (await r.json()).data;}
async function open(){runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:true,viewport:{width:390,height:844}});page=workbench.page;page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));}
try{
 await open();const project=await write('POST','/projects',{name:'复盘记录实际验证',key:'RETROUI',default_ticket_type:'general'}),base='/projects/'+project.id;
 const task=await write('POST',base+'/tickets',{title:'唯一来源任务',type:'general',definition:{description:'Existing work',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'});
 const before=await read('/tickets/'+task.id);await page.goto(runtime.origin+base+'/tickets/'+task.id);
 await page.getByRole('link',{name:'复盘当前任务',exact:true}).click();await page.locator('#retro-title').waitFor();
 assert.equal((await read(base+'/retrospectives')).length,0,'opening the work-scope entry is not permission to create a record');
 const original='\n任务复盘原文 <script>window.injected=true</script>\n';
 await page.getByLabel('复盘标题（必填）',{exact:true}).fill('唯一工作复盘');await page.getByLabel('复盘正文（可空）',{exact:true}).fill(original);
 await page.getByLabel('尚不清楚的材料（每行一项）',{exact:true}).fill('未提供外部对话\n没有新的运行日志');
 await page.getByLabel('本次明确发起的要求（必填）',{exact:true}).fill('用户要求复盘此任务，复用现有证据，不调用模型');
 await page.getByRole('button',{name:'发起本范围复盘',exact:true}).click();await page.locator('[data-retro-status]').filter({hasText:'复盘已保存'}).waitFor();
 let records=await read(base+'/retrospectives');assert.equal(records.length,1);const id=records[0].id;
 assert.equal(await page.locator('[data-retro-id="'+id+'"]').count(),1,'newly created original is immediately linked in its index');
 await page.getByRole('heading',{name:'工作复盘详情',exact:true}).waitFor();
 assert.equal((await read('/retrospectives/'+id)).body,original);assert.equal(await page.evaluate(()=>window.injected),undefined);
 await page.getByRole('link',{name:'项目复盘索引',exact:true}).click();await page.locator('[data-retro-id="'+id+'"]').waitFor();assert.equal(await page.locator('[data-retro-id="'+id+'"]').count(),1);
 assert.equal(await page.locator('.retrospective-index').getByText(original,{exact:true}).count(),0,'root index must not copy the report body');
 await page.locator('[data-retro-id="'+id+'"] a').click();await page.getByRole('heading',{name:'工作复盘详情',exact:true}).waitFor();assert.equal(await page.locator('#retro-body').inputValue(),original);
 assert.equal(new URL(await page.getByRole('link',{name:'返回原工作范围',exact:true}).getAttribute('href'),runtime.origin).pathname,base+'/tickets/'+task.id);
 pass('actual task entry creates one linked document and the root index opens the same original','No creation on read; exact text/unknowns retained; no fourth column or duplicate report body.');
 const draft=original+'尚未提交的补充';await page.locator('#retro-body').fill(draft);
 await page.waitForFunction(async draft=>Object.values((await window.__acbReadDrafts()).drafts).some(raw=>{try{return JSON.parse(raw).values?.body===draft;}catch{return false;}}),draft);
 const detail=new URL(page.url()).pathname+new URL(page.url()).search;await workbench.context.close();workbench=undefined;await runtime.stop();await open();await page.goto(runtime.origin+detail);
 await page.waitForFunction(draft=>document.querySelector('#retro-body')?.value===draft,draft);assert.equal((await read('/retrospectives/'+id)).body,original);
 pass('actual browser and service restart retain a separate exact native report draft','A draft does not overwrite the saved original, including its initial newline.');
 const remoteUnknown='另一窗口明确标注：尚未取得回归日志';
 let saved=await read('/retrospectives/'+id);saved=await write('PATCH','/retrospectives/'+id,{body:'Other window saved newer evidence',title:'另一窗口更新后的复盘标题',unknowns:[remoteUnknown],receipt:'另一窗口暂存的收尾说明'},saved.etag);
 await page.getByRole('button',{name:'保存复盘草稿',exact:true}).click();await page.getByRole('button',{name:'核对后保留我的复盘改动',exact:true}).waitFor();
 assert.equal(await page.locator('#retro-body').inputValue(),draft);assert.equal((await read('/retrospectives/'+id)).body,saved.body);
 assert.ok((await page.locator('[data-retro-latest]').textContent()).includes(remoteUnknown),'conflict review must show updated unknowns, not only body');
 await page.getByRole('button',{name:'核对后保留我的复盘改动',exact:true}).click();await page.getByRole('button',{name:'保存复盘草稿',exact:true}).click();
 await page.locator('[data-retro-status]').filter({hasText:'复盘已保存'}).waitFor();const rebased=await read('/retrospectives/'+id);assert.equal(rebased.body,draft);
 assert.equal(rebased.title,saved.title);assert.deepEqual(rebased.unknowns,[remoteUnknown]);assert.equal(rebased.receipt,saved.receipt);
 pass('concurrent report change rejects stale overwrite until explicit review','The current original and preserved draft are both visible before an owner chooses the new base.');
 const requests=[];let loseOnce=true;await page.route('**/api/v1/retrospectives/'+id,async route=>{if(route.request().method()!=='PATCH')return route.continue();requests.push({key:route.request().headers()['idempotency-key'],body:route.request().postData()});const response=await route.fetch();if(loseOnce){loseOnce=false;assert.equal(response.status(),200);await route.abort('failed');}else await route.fulfill({response});});
 await page.locator('#retro-body').fill('明确保存，但响应丢失');await page.getByRole('button',{name:'保存复盘草稿',exact:true}).click();await page.getByRole('button',{name:'核对原复盘请求',exact:true}).waitFor();
 await page.waitForFunction(()=>!document.querySelector('[data-retro-retry]')?.disabled);
 const committed=await read('/retrospectives/'+id);await page.getByRole('link',{name:'项目复盘索引',exact:true}).click();await page.locator('[data-retro-id="'+id+'"] a').waitFor();await page.locator('[data-retro-id="'+id+'"] a').click();
 await page.getByRole('button',{name:'核对原复盘请求',exact:true}).waitFor();assert.equal(requests.length,1);await page.getByRole('button',{name:'核对原复盘请求',exact:true}).click();
 await page.locator('[data-retro-status]').filter({hasText:'复盘已保存'}).waitFor();assert.deepEqual(requests[1],requests[0]);assert.equal((await read('/retrospectives/'+id)).revision,committed.revision);await page.unrouteAll({behavior:'wait'});
 await page.getByLabel('简短收尾回执（零产出时必填）',{exact:true}).fill('本轮仅记录，无需新增改进');await page.getByRole('button',{name:'完成本次复盘',exact:true}).click();
 await page.locator('[data-retro-status]').filter({hasText:'复盘已记录'}).waitFor();await page.getByRole('button',{name:'读取复盘修订历史',exact:true}).click();await page.locator('[data-retro-history] article').first().waitFor();
 assert.equal((await read('/retrospectives/'+id)).state,'recorded');
 pass('actual lost-save navigation retries only the original command and finalizes immutable report history','No duplicate revision after explicit same-key recovery; recorded reports expose their original revisions.');
 await page.getByRole('link',{name:'项目复盘索引',exact:true}).click();await page.getByRole('button',{name:'发起本范围复盘',exact:true}).waitFor();await page.locator('#retro-title').fill('根看板零产出');
 await page.getByLabel('本次明确发起的要求（必填）',{exact:true}).fill('明确复盘根看板，无有用新增材料');await page.getByRole('button',{name:'发起本范围复盘',exact:true}).click();await page.locator('[data-retro-status]').filter({hasText:'复盘已保存'}).waitFor();
 await page.getByLabel('简短收尾回执（零产出时必填）',{exact:true}).fill('未发现有用改进，无需报告或新任务');await page.getByRole('button',{name:'完成本次复盘',exact:true}).focus();await page.keyboard.press('Enter');
 await page.locator('[data-retro-status]').filter({hasText:'复盘已记录'}).waitFor();records=await read(base+'/retrospectives');assert.equal(records.length,2);
 const zero=await read('/retrospectives/'+records.find(r=>r.ticket_id===null).id);assert.equal(zero.body,'');assert.equal(zero.receipt,'未发现有用改进，无需报告或新任务');
 assert.deepEqual(await read('/tickets/'+task.id),before);assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 const store=openStore(join(dataDirectory,'board.sqlite'));try{assert.equal(store.db.prepare('SELECT count(*) n FROM tickets').get().n,1);assert.equal(store.db.prepare('SELECT count(*) n FROM provider_effects').get().n,0);}finally{store.close();}
 await page.screenshot({path:join(evidence,'records-mobile.png'),fullPage:true});
 pass('390px keyboard zero-output receipt closes without a report, action ticket, task transition or model invocation','Root board and task scope are distinct; all existing work and owner state are unchanged.');
}catch(error){
 if(page){const diagnostic=await page.evaluate(()=>({url:location.pathname+location.search,error:document.querySelector('#retro-error')?.textContent,status:document.querySelector('[data-retro-status]')?.textContent,invalid:[...document.querySelectorAll('#retro-form :invalid')].map(e=>({id:e.id,reason:e.validationMessage})),text:document.querySelector('.retrospectives-page')?.innerText})).catch(()=>null);console.log(JSON.stringify(diagnostic));}
 results.push({scenario:'record-layer acceptance',status:'fail',observed:error.message});throw error;
}
finally{await workbench?.context.close().catch(()=>{});await runtime?.stop();await writeFile(join(evidence,'records-results.json'),JSON.stringify({date:new Date().toISOString().slice(0,10),evidence_kind:'actual local SQLite/API/native drafts/Edge390px; no live provider calls',results},null,2));assert.ok(root.startsWith(prefix));await rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
