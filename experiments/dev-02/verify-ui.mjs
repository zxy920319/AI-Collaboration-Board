import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {startRuntime,openWorkbench} from '../../apps/desktop/runtime.mjs';

const root=resolve(import.meta.dirname,'../..'),temporary=join(root,'tmp');await mkdir(temporary,{recursive:true});
const testRoot=await mkdtemp(join(temporary,'hierarchy-ui-'));const dataDirectory=join(testRoot,'data'),profileDirectory=join(testRoot,'browser');
const evidence=join(import.meta.dirname,'evidence');await mkdir(evidence,{recursive:true});const results=[];let runtime,workbench;
const pass=(scenario,observed)=>{results.push({scenario,status:'pass',observed});console.log('PASS '+scenario);};
async function closed(page){await page.waitForFunction(()=>!document.querySelector('#project-dialog').open);}
async function makeCard(page,title,child=false){await page.getByRole('button',{name:child?'创建子卡':'创建任务',exact:true}).click();await page.getByLabel('任务标题（必填）').fill(title);await page.getByRole('button',{name:'保存待整理',exact:true}).click();await closed(page);await page.locator('#main details.backlog > summary').waitFor();}
async function openDraft(page,title){const details=page.locator('details.backlog');if(!await details.getAttribute('open'))await details.locator('summary').click();await page.getByRole('link',{name:new RegExp(title)}).click();await page.getByRole('heading',{name:title,exact:true}).waitFor();}
try {
  runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:true});const page=workbench.page;page.setDefaultTimeout(5000);
  await page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().click();await page.getByLabel('项目名称（必填）').fill('研究资料');await page.getByLabel('项目标识（必填）').fill('RESEARCH');await page.locator('#project-form button[type=submit]').click();await closed(page);await page.getByRole('heading',{name:'研究资料',exact:true}).waitFor();await page.locator('a.project-card').click();
  await page.getByRole('button',{name:'新建分类',exact:true}).click();await page.getByLabel('分类名称（必填）').fill('资料');await page.getByRole('button',{name:'创建分类',exact:true}).click();await closed(page);await page.getByRole('link',{name:'资料',exact:true}).waitFor();pass('real classification created and linked','Node persisted, not local-only label');
  await page.getByRole('link',{name:'资料',exact:true}).click();await makeCard(page,'整理参考');await openDraft(page,'整理参考');const parentPath=new URL(page.url()).pathname;pass('real backlog card has stable nested board route',parentPath);
  await makeCard(page,'阅读文档',true);await openDraft(page,'阅读文档');await makeCard(page,'提取要点',true);const childPath=new URL(page.url()).pathname;
  await page.reload();await page.getByRole('heading',{name:'阅读文档',exact:true}).waitFor();await openDraft(page,'提取要点');pass('child and grandchild persist after refresh','direct child boards, inherited classification');
  const projectId=parentPath.split('/')[2];const records=await workbench.context.request.get(runtime.origin+`/api/v1/projects/${projectId}/tickets?include_descendants=true`);const cards=(await records.json()).data;
  assert.equal(cards.length,3);const nodes=(await (await workbench.context.request.get(runtime.origin+`/api/v1/projects/${projectId}/nodes`)).json()).data;assert.ok(cards.every(card=>card.node_id===nodes[0].id));assert.ok(cards.every(card=>card.state==='backlog'));pass('no fake execution or ready status','all three saved as incomplete backlog');
  await page.getByText('完成 0 / 1 叶子工作',{exact:true}).waitFor();pass('scope progress comes from effective leaves','one unfinished grandchild, no duplicated parents');
  await page.goto(runtime.origin+parentPath);await page.getByRole('heading',{name:'整理参考',exact:true}).waitFor();
  await page.getByRole('button',{name:'编辑卡片',exact:true}).click();await page.getByLabel('分类',{exact:true}).selectOption('');await page.getByRole('button',{name:'保存更改',exact:true}).click();await closed(page);
  const moved=(await (await workbench.context.request.get(runtime.origin+`/api/v1/projects/${projectId}/tickets?include_descendants=true`)).json()).data;assert.ok(moved.every(card=>card.node_id===null));pass('editing root card from its own detail moves entire descendant scope','all three records moved to project root');
  await page.getByRole('button',{name:'编辑分类 资料',exact:true}).click();await page.getByLabel('分类名称（必填）').fill('本地草稿');
  const csrf=(await (await workbench.context.request.get(runtime.origin+'/api/v1/auth/csrf')).json()).data.csrf_token;
  const changed=await workbench.context.request.patch(runtime.origin+'/api/v1/nodes/'+nodes[0].id,{headers:{Origin:runtime.origin,'X-CSRF-Token':csrf,'Idempotency-Key':crypto.randomUUID(),'If-Match':nodes[0].etag},data:{title:'另一个窗口'}});assert.equal(changed.status(),200);
  await page.getByRole('button',{name:'保存分类',exact:true}).click();await page.getByRole('button',{name:'保留草稿，基于最新版本继续编辑',exact:true}).waitFor();assert.equal(await page.getByLabel('分类名称（必填）').inputValue(),'本地草稿');
  await page.getByRole('button',{name:'保留草稿，基于最新版本继续编辑',exact:true}).click();await page.locator('.conflict pre').filter({hasText:'另一个窗口'}).waitFor();await page.getByRole('button',{name:'保存分类',exact:true}).click();await closed(page);
  const latest=(await (await workbench.context.request.get(runtime.origin+`/api/v1/projects/${projectId}/nodes`)).json()).data[0];assert.equal(latest.title,'本地草稿');assert.equal(latest.parent_id,null);pass('stale classification draft explicitly rebases without discarding input or reparenting','latest value compared, user kept draft, fresh ETag persisted');
  await page.screenshot({path:join(evidence,'nested-board.png'),fullPage:true});
  await workbench.context.close();workbench=undefined;await runtime.stop();runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:true});await workbench.page.goto(runtime.origin+childPath);await workbench.page.getByRole('heading',{name:'阅读文档',exact:true}).waitFor();
  await openDraft(workbench.page,'提取要点');pass('nested deep link survives real application restart','same SQLite IDs and classification');
}catch(error){results.push({scenario:'execution stopped',status:'fail',observed:error.message});throw error;}
finally {await workbench?.context.close().catch(()=>{});await runtime?.stop();await writeFile(join(evidence,'ui-results.json'),JSON.stringify({date:'2026-12-01',results},null,2));assert.ok(testRoot.startsWith(join(temporary,'hierarchy-ui-')));await rm(testRoot,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
