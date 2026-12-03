import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {startRuntime,openWorkbench} from '../../apps/desktop/runtime.mjs';

const root=resolve(import.meta.dirname,'../..'),temporary=join(root,'tmp');await mkdir(temporary,{recursive:true});
const testRoot=await mkdtemp(join(temporary,'instruction-ui-'));const dataDirectory=join(testRoot,'data'),profileDirectory=join(testRoot,'browser');
const evidence=join(import.meta.dirname,'evidence');await mkdir(evidence,{recursive:true});const results=[];let runtime,workbench;
const pass=(scenario,observed)=>{results.push({scenario,status:'pass',observed});console.log('PASS '+scenario);};
async function closed(page){await page.waitForFunction(()=>!document.querySelector('#project-dialog').open);}
async function makeCard(page,title,child=false){await page.getByRole('button',{name:child?'创建子卡':'创建任务',exact:true}).click();await page.getByLabel('任务标题（必填）').fill(title);await page.getByRole('button',{name:'保存待整理',exact:true}).click();await closed(page);await page.locator('#main details.backlog > summary').waitFor();}
async function openDraft(page,title){const details=page.locator('details.backlog');if(!await details.getAttribute('open'))await details.locator('summary').click();await page.getByRole('link',{name:new RegExp(title)}).click();await page.getByRole('heading',{name:title,exact:true}).waitFor();}
try {
 runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:true});const page=workbench.page;page.setDefaultTimeout(5000);
 await page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().click();await page.getByLabel('项目名称（必填）').fill('统一指令');await page.getByLabel('项目标识（必填）').fill('RULES');await page.locator('#project-form button[type=submit]').click();await closed(page);await page.locator('a.project-card').click();const path=new URL(page.url()).pathname;
 await page.getByRole('button',{name:'编辑 Instructions',exact:true}).click();await page.getByLabel('Instructions 正文（必填）').fill('先核对要求，再修改代码。');await page.getByRole('button',{name:'保存草稿',exact:true}).click();await closed(page);await page.getByText('Instructions 尚未发布',{exact:true}).waitFor();pass('instruction draft does not publish or imply synchronization','owner project authority');
 await page.getByRole('button',{name:'发布 Instructions',exact:true}).click();await page.getByLabel('发布说明（必填）').fill('项目初始规则');await page.getByRole('button',{name:'确认发布',exact:true}).click();await closed(page);await page.getByText('Instructions 当前版本 v1',{exact:true}).waitFor();
 await page.getByRole('button',{name:'编辑 Instructions',exact:true}).click();await page.locator('.published-body').filter({hasText:'先核对要求，再修改代码。'}).waitFor();await page.getByLabel('Instructions 正文（必填）').fill('第二版草稿');await page.getByRole('button',{name:'保存草稿',exact:true}).click();await closed(page);await page.getByText('Instructions 当前版本 v1',{exact:true}).waitFor();pass('editing next draft preserves published original','v1 still current; no automatic instruction ack');
 const current=(await (await workbench.context.request.get(runtime.origin+'/api/v1'+path+'/instruction')).json()).data;assert.equal(current.published.revision,1);assert.equal(current.draft_body,'第二版草稿');
 await page.screenshot({path:join(evidence,'instruction-authority.png'),fullPage:true});
 await workbench.context.close();workbench=undefined;await runtime.stop();runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:true});await workbench.page.goto(runtime.origin+path);await workbench.page.getByText('Instructions 当前版本 v1',{exact:true}).waitFor();pass('unique instructions and exact revision survive actual restart','published body and next draft separated');
}catch(error){results.push({scenario:'execution stopped',status:'fail',observed:error.message});throw error;}
finally {await workbench?.context.close().catch(()=>{});await runtime?.stop();await writeFile(join(evidence,'ui-results.json'),JSON.stringify({date:'2026-12-01',results},null,2));assert.ok(testRoot.startsWith(join(temporary,'instruction-ui-')));await rm(testRoot,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
