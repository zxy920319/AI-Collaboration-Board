import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {startRuntime,openWorkbench} from '../../apps/desktop/runtime.mjs';
import {createServer} from 'node:http';
import {once} from 'node:events';

const root=resolve(import.meta.dirname,'../..');const temporary=join(root,'tmp');
await mkdir(temporary,{recursive:true});
const testRoot=await mkdtemp(join(temporary,'projects-ui-'));
const dataDirectory=join(testRoot,'data');const profileDirectory=join(testRoot,'browser');
const evidence=join(import.meta.dirname,'evidence');await mkdir(evidence,{recursive:true});
const results=[];const errors=[];let runtime,workbench;
const first='家庭 AI 资料库',second='旅行影像策划',renamed='家庭 A 草稿';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function pass(scenario,observed){results.push({scenario,status:'pass',observed});console.log('PASS '+scenario);}
async function waitDialog(page,open){await page.waitForFunction(value=>document.querySelector('#project-dialog').open===value,open);}
async function create(page,name,key){
  await page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().click();
  await page.getByLabel('项目名称（必填）').fill(name);await page.getByLabel('项目标识（必填）').fill(key);
  await page.locator('#project-description').fill(key==='HOME'?'图片、模型与长期参考，按项目保存在本机。':'把想去的地方、摄影参考与旅途灵感放在一起。');
  await page.locator('#project-form button[type=submit]').click();await waitDialog(page,false);
  await page.getByRole('heading',{name,exact:true}).waitFor();
}
try {
  runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:true});
  let page=workbench.page;page.on('pageerror',error=>errors.push(error.message));
  await page.getByRole('heading',{name:'从第一个项目开始'}).waitFor();pass('first launch empty and already paired','no signup/payment/seed tasks');
  await create(page,first,'HOME');assert.equal(new URL(page.url()).pathname,'/');pass('create stays on Projects home','real project POST; explicit card navigation');
  await page.reload();await page.getByRole('heading',{name:first,exact:true}).waitFor();pass('refresh retains real project',first);
  await create(page,second,'TRAVEL');
  const firstCard=page.locator('a.project-card').filter({has:page.getByRole('heading',{name:first,exact:true})});
  const projectPath=await firstCard.getAttribute('href');await firstCard.click();
  await page.getByRole('heading',{name:first,exact:true}).waitFor();
  for(const name of ['To do','In progress','Done'])await page.getByRole('heading',{name,exact:true}).waitFor();
  assert.equal(await page.locator('.column').count(),3);assert.equal(await page.locator('.card').count(),0);pass('project card and stable deep link open empty three-column board',projectPath);
  await page.getByRole('button',{name:'项目设置',exact:true}).click();await page.getByLabel('项目名称（必填）').fill(renamed);await page.getByRole('button',{name:'取消',exact:true}).click();
  await page.getByRole('link',{name:'← 所有项目'}).click();await page.getByRole('button',{name:'设置 '+second,exact:true}).click();await waitDialog(page,true);
  assert.equal(await page.getByLabel('项目名称（必填）').inputValue(),second);await page.getByRole('button',{name:'取消',exact:true}).click();
  await page.getByRole('button',{name:'设置 '+first,exact:true}).click();await waitDialog(page,true);assert.equal(await page.getByLabel('项目名称（必填）').inputValue(),renamed);
  await page.getByLabel('项目底色').fill('#e4e6f4');await page.getByRole('button',{name:'保存更改',exact:true}).click();await waitDialog(page,false);
  await page.getByRole('heading',{name:renamed,exact:true}).waitFor();
  const colorCheck=await workbench.context.request.get(runtime.origin+'/api/v1/projects');const colorProjects=(await colorCheck.json()).data;
  assert.equal(colorProjects.find(project=>project.key==='HOME').background.color,'#e4e6f4');assert.equal(colorProjects.find(project=>project.key==='TRAVEL').background.color,'#f5f2eb');
  pass('project drafts and saved color are isolated','first draft restored; second unchanged');
  await page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().click();await page.getByLabel('项目名称（必填）').fill('保留输入的重复项目');await page.getByLabel('项目标识（必填）').fill('HOME');
  await page.locator('#project-form button[type=submit]').click();await page.locator('#form-error').filter({hasText:'请检查项目标识'}).waitFor();
  assert.equal(await page.getByLabel('项目名称（必填）').inputValue(),'保留输入的重复项目');pass('duplicate key retains entered form and stays open','409 shown, no fake success');
  await page.getByRole('button',{name:'取消',exact:true}).click();
  await page.getByRole('button',{name:'设置 '+renamed,exact:true}).click();await page.getByRole('button',{name:'归档项目',exact:true}).click();await waitDialog(page,false);
  await page.waitForFunction(()=>document.querySelectorAll('a.project-card').length===1);
  await page.getByRole('button',{name:'已归档',exact:true}).click();await page.getByRole('heading',{name:renamed,exact:true}).waitFor();
  await page.getByRole('button',{name:'设置 '+renamed,exact:true}).click();await page.getByRole('button',{name:'恢复项目',exact:true}).click();await waitDialog(page,false);
  await page.getByRole('button',{name:'返回项目',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('a.project-card').length===2);pass('archive and restore preserve projects','no deletion or example reload');
  await page.screenshot({path:join(evidence,'projects-desktop.png'),fullPage:true});
  await page.getByRole('button',{name:'设置 '+renamed,exact:true}).click();await page.getByLabel('项目名称（必填）').fill('重启后保留的项目草稿');await page.getByRole('button',{name:'取消',exact:true}).click();
  await workbench.context.close();workbench=undefined;await runtime.stop();runtime=undefined;
  runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:true});page=workbench.page;page.on('pageerror',error=>errors.push(error.message));
  await page.getByRole('heading',{name:renamed,exact:true}).waitFor();await page.getByRole('button',{name:'设置 '+renamed,exact:true}).click();await waitDialog(page,true);
  assert.equal(await page.getByLabel('项目名称（必填）').inputValue(),'重启后保留的项目草稿');await page.getByRole('button',{name:'取消',exact:true}).click();pass('real service and browser restart retain projects and drafts','same isolated SQLite and private browser profile');
  await page.getByRole('button',{name:'设置 '+second,exact:true}).click();await waitDialog(page,true);
  const other=await workbench.context.newPage();await other.goto(runtime.origin);await other.getByRole('heading',{name:second,exact:true}).waitFor();
  await other.getByRole('button',{name:'设置 '+second,exact:true}).click();await other.getByLabel('项目说明（可选）').fill('在另一个窗口更新的说明');
  await other.getByRole('button',{name:'保存更改',exact:true}).click();await waitDialog(other,false);
  await page.getByLabel('项目名称（必填）').fill('等待核对的旅行草稿');await page.getByRole('button',{name:'保存更改',exact:true}).click();
  await page.getByRole('button',{name:'保留草稿，基于最新版本继续编辑',exact:true}).waitFor();
  assert.equal(await page.getByLabel('项目名称（必填）').inputValue(),'等待核对的旅行草稿');
  assert.ok(await page.locator('.conflict').textContent().then(text=>text.includes('在另一个窗口更新的说明')));
  const actual=await workbench.context.request.get(runtime.origin+'/api/v1/projects');const actualBody=await actual.json();assert.equal(actualBody.data.find(project=>project.key==='TRAVEL').name,second);
  await page.getByRole('button',{name:'取消',exact:true}).click();await other.close();pass('concurrent edit rejects stale ETag and retains draft','412; latest values shown; no automatic overwrite');
  let dropped=false;const requestKeys=[];
  await page.route('**/api/v1/projects',async route=>{
    if(route.request().method()==='POST') {
      requestKeys.push(route.request().headers()['idempotency-key']);
      if(!dropped){dropped=true;await route.fetch();await route.abort('failed');return;}
    }
    await route.continue();
  });
  const unsafe='<img src=x onerror=window.__xssProbe=1> 网络恢复测试';
  await page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().click();await page.getByLabel('项目名称（必填）').fill(unsafe);await page.getByLabel('项目标识（必填）').fill('NETWORK');
  await page.locator('#project-form button[type=submit]').click();await page.getByRole('button',{name:'使用原请求重试',exact:true}).waitFor();
  await page.getByRole('button',{name:'使用原请求重试',exact:true}).click();await waitDialog(page,false);await page.getByRole('heading',{name:unsafe,exact:true}).waitFor();
  assert.equal(requestKeys.length,2);assert.equal(requestKeys[0],requestKeys[1]);
  assert.equal(await page.locator('.project-grid img').count(),0);assert.equal(await page.evaluate(()=>window.__xssProbe),undefined);
  pass('accepted request with lost response retries original UUID without duplicate','real server request completed then transport aborted; replay returns same project');
  pass('user-authored markup remains text','no injected element or script execution');
  await page.unroute('**/api/v1/projects');
  await page.getByRole('button',{name:'设置 '+unsafe,exact:true}).click();await page.getByRole('button',{name:'归档项目',exact:true}).click();await waitDialog(page,false);
  await page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().click();await page.getByLabel('项目名称（必填）').fill('键盘取消保留的草稿');await page.keyboard.press('Escape');await waitDialog(page,false);
  await page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().click();await waitDialog(page,true);assert.equal(await page.getByLabel('项目名称（必填）').inputValue(),'键盘取消保留的草稿');await page.keyboard.press('Escape');await waitDialog(page,false);
  pass('keyboard Escape closes dialog without losing draft','native dialog focus and named inputs');
  await page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().click();await page.getByLabel('项目名称（必填）').fill('本机保存确认测试');await page.getByLabel('项目标识（必填）').fill('GUARDED');
  let projectWrites=0;const countWrites=request=>{if(request.method()==='POST'&&request.url()===runtime.origin+'/api/v1/projects')projectWrites++;};page.on('request',countWrites);
  await page.evaluate(()=>{window.__testPersist=window.__acbPersistDraft;window.__acbPersistDraft=async()=>{throw new Error('injected disk failure');};});
  await page.locator('#project-form button[type=submit]').click();await page.locator('#form-error').filter({hasText:'草稿尚未存到本机'}).waitFor();
  assert.equal(projectWrites,0);assert.equal(await page.getByLabel('项目名称（必填）').inputValue(),'本机保存确认测试');
  await page.evaluate(()=>{window.__acbPersistDraft=window.__testPersist;delete window.__testPersist;});
  await page.getByRole('button',{name:'使用原请求重试',exact:true}).click();await waitDialog(page,false);await page.getByRole('heading',{name:'本机保存确认测试',exact:true}).waitFor();
  assert.equal(projectWrites,1);page.off('request',countWrites);pass('mutation waits for durable native draft acknowledgement','native failure => zero POSTs; retry after recovery succeeds');
  await page.getByRole('button',{name:'设置 本机保存确认测试',exact:true}).click();await page.getByRole('button',{name:'归档项目',exact:true}).click();await waitDialog(page,false);
  await page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().click();await page.getByLabel('项目名称（必填）').fill('退出失败保留的草稿');await page.keyboard.press('Escape');await waitDialog(page,false);
  await page.route('**/api/v1/auth/logout',route=>route.abort('failed'));await page.getByRole('button',{name:'退出会话',exact:true}).click();
  await page.locator('#toast').filter({hasText:'暂时无法连接本机服务'}).waitFor();
  const draftsAfterFailedLogout=await page.evaluate(()=>window.__acbReadDrafts());assert.ok(Object.values(draftsAfterFailedLogout.drafts).some(value=>value.includes('退出失败保留的草稿')));
  await page.unroute('**/api/v1/auth/logout');pass('failed logout preserves private drafts','no draft purge before server acknowledgement');
  await page.setViewportSize({width:390,height:844});await page.reload();await page.getByRole('heading',{name:renamed,exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:join(evidence,'projects-mobile.png'),fullPage:true});pass('mobile viewport remains usable','390x844, no horizontal overflow');
  assert.ok(!page.url().includes(runtime.pairingCode));assert.deepEqual(errors,[]);pass('no page errors or pairing secret in URL','native request-only pairing; HttpOnly session');
  const cdp=await workbench.context.newCDPSession(page);const commandLine=await cdp.send('Browser.getBrowserCommandLine');assert.ok(!commandLine.arguments.includes('--no-sandbox'));assert.ok(commandLine.arguments.includes('--remote-debugging-pipe'));await cdp.detach();
  pass('modern browser renderer sandbox remains enabled','no --no-sandbox; private debugging pipe');
  let foreignRequests=0;const foreignServer=createServer((_request,response)=>{foreignRequests++;response.end('should never be reached');});
  foreignServer.listen(0,'127.0.0.1');await once(foreignServer,'listening');
  try {const foreign=await workbench.context.newPage();await assert.rejects(foreign.goto('http://127.0.0.1:'+foreignServer.address().port));assert.equal(foreignRequests,0);await foreign.close();}
  finally {await new Promise(resolve=>foreignServer.close(resolve));}
  pass('foreign loopback origin blocked before cookie transmission','different-port listener receives zero requests');
  const browserClosed=new Promise(resolve=>workbench.context.once('close',resolve));runtime.child.kill();await browserClosed;pass('unexpected service exit closes native browser authority','browser context closed after child termination');
}catch(error){results.push({scenario:'execution stopped',status:'fail',observed:error.message});throw error;}
finally {
  if(workbench)await workbench.context.close().catch(()=>{});if(runtime)await runtime.stop();
  await writeFile(join(evidence,'ui-results.json'),JSON.stringify({date:'2026-12-01',results},null,2));
  assert.ok(testRoot.startsWith(join(temporary,'projects-ui-')));await rm(testRoot,{recursive:true,force:true,maxRetries:10,retryDelay:100});
}
