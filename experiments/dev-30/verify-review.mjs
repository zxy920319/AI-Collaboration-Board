import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {startRuntime,openWorkbench} from '../../apps/desktop/runtime.mjs';
const prefix=resolve('tmp/candidate-review-'),root=await mkdtemp(prefix),dataDirectory=join(root,'data'),evidence=join(import.meta.dirname,'evidence');await mkdir(evidence,{recursive:true});let runtime,workbench,page;const results=[];
async function read(path){const r=await workbench.context.request.get(runtime.origin+'/api/v1'+path);assert.equal(r.status(),200,await r.text());return (await r.json()).data;}
async function write(method,path,data,etag){const csrf=(await read('/auth/csrf')).csrf_token,r=await workbench.context.request.fetch(runtime.origin+'/api/v1'+path,{method,headers:{Origin:runtime.origin,'X-CSRF-Token':csrf,'Idempotency-Key':crypto.randomUUID(),...(etag?{'If-Match':etag}:{})},data});assert.ok(r.ok(),await r.text());return (await r.json()).data;}
async function check(scenario,run){try{await run();results.push({scenario,status:'pass'});console.log('PASS '+scenario);}catch(error){results.push({scenario,status:'fail',observed:error.message});console.log('FAIL '+scenario);}}
try{
 runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory:join(root,'browser'),headless:true,viewport:{width:390,height:844}});page=workbench.page;page.setDefaultTimeout(4500);
 const p=await write('POST','/projects',{name:'Review regressions',key:'REVIEWUI',default_ticket_type:'general'}),base='/projects/'+p.id,a=await write('POST',base+'/nodes',{title:'Original classification'}),b=await write('POST',base+'/nodes',{title:'Different classification'});
 async function publish(body){let i=await read(base+'/instruction');i=await write('PATCH',base+'/instruction',{body},i.etag);return write('POST',base+'/instruction/publish',{change_note:'Owner publication'},i.etag);}
 await publish('Original instruction');let parent=await write('POST',base+'/tickets',{title:'Stable parent name',node_id:a.id,type:'general',definition:{description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'});
 const retro=await write('POST',base+'/retrospectives',{scope:'ticket',ticket_id:parent.id,title:'Scope review',body:'Observed actual evidence',source_ids:[parent.id],user_instruction:'Explicit request'});
 async function propose(title,source=retro){return write('POST',base+'/knowledge-candidates',{retro_id:source.id,retro_revision:source.revision,proposal_key:crypto.randomUUID(),title,body:'Concrete change '+title,future_use:'Avoid a precise repeated problem',applicability:{module:'API',change_type:'Change',version:'Current'},evidence:['Actual review'],assumptions:[],suggested_classification:'improvement',change_type:'add',replaces:[]});}
 async function approve(c,classification='improvement'){return write('POST','/knowledge-candidates/'+c.id+'/review',{decision:'approve',classification,target:classification==='improvement'?null:{kind:'instruction',document_id:p.id},receipt:'Owner confirms exact proposal'},c.etag);}
 const action=await approve(await propose('Unconfirmed success response')),moved=await approve(await propose('Confirmation scope'));
 await check('unrelated action success cannot clear the original pending operation without its linked candidate identity',async()=>{
  await page.goto(runtime.origin+base+'?section=experience&candidate='+action.id);await page.getByLabel('改进票验收（每行一项，必填）',{exact:true}).fill('Exact criterion');await page.getByLabel('已核对父卡、工作范围与验收；建立普通任务',{exact:true}).check();
  const url='**/api/v1/retrospectives/'+retro.id+'/actions';await page.route(url,async route=>{const input=route.request().postDataJSON();await route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({data:{...parent,...input,id:crypto.randomUUID(),etag:'"unrelated-ticket"',archived:false},meta:{request_id:crypto.randomUUID()}})});});
  await page.getByRole('button',{name:'确认建立普通改进票',exact:true}).click();await page.getByRole('button',{name:'核对原候选请求',exact:true}).waitFor();await page.waitForFunction(()=>!document.querySelector('[data-candidate-retry]')?.disabled);assert.equal((await read('/knowledge-candidates/'+action.id)).implementation.ticket_id,null);await page.unrouteAll({behavior:'wait'});
  await page.getByRole('button',{name:'核对原候选请求',exact:true}).click();await page.locator('[data-candidate-status]').filter({hasText:'改进票已关联'}).waitFor();
 });
 await page.unrouteAll({behavior:'wait'});
 await check('saved action confirmation is invalidated when the same parent moves to another classification',async()=>{
  const path=base+'?section=experience&candidate='+moved.id;await page.goto(runtime.origin+path);await page.getByLabel('改进票验收（每行一项，必填）',{exact:true}).fill('Exact criterion');await page.getByLabel('已核对父卡、工作范围与验收；建立普通任务',{exact:true}).check();
  await page.waitForFunction(async()=>Object.values((await window.__acbReadDrafts()).drafts).some(raw=>{try{return JSON.parse(raw).values?.action_confirmed===true;}catch{return false;}}));
  await page.getByRole('link',{name:'经验与改进索引',exact:true}).click();await page.getByRole('heading',{name:'经验与改进',exact:true}).waitFor();parent=await read('/tickets/'+parent.id);await write('PATCH','/tickets/'+parent.id,{node_id:b.id},parent.etag);
  await page.goto(runtime.origin+path);const confirm=page.getByLabel('已核对父卡、工作范围与验收；建立普通任务',{exact:true});await confirm.waitFor();assert.equal(await confirm.isChecked(),false);assert.ok((await page.locator('[data-candidate-status]').textContent()).includes('范围已变化'));
 });
 await check('retrospective entry lists only proposals linked to that exact source',async()=>{
  const other=await write('POST',base+'/retrospectives',{scope:'board',ticket_id:null,title:'Other source',body:'Other source evidence',source_ids:[],user_instruction:'Explicit other scope'}),unrelated=await propose('Unrelated proposal',other);
  await page.goto(runtime.origin+base+'?section=experience&retro='+retro.id);await page.locator('#candidate-title').waitFor();assert.equal(await page.locator('[data-candidate-id="'+unrelated.id+'"]').count(),0);assert.ok(await page.locator('[data-candidate-id="'+moved.id+'"]').count()>0);
 });
 await check('current detail and immutable history expose the exact recorded publication excerpt and owner receipt',async()=>{
  const c=await approve(await propose('Inspect historical proof'),'recommendation'),excerpt='Exact historically applied source',receipt='Owner checked this exact historical publication',pub=await publish(excerpt);
  await write('POST','/knowledge-candidates/'+c.id+'/implementation',{kind:'publication',revision:pub.revision,sha256:pub.sha256,excerpt,receipt},c.etag);await publish('A later changed original');
  await page.goto(runtime.origin+base+'?section=experience&candidate='+c.id);const proof=page.locator('[data-candidate-proof]').first();await proof.waitFor();assert.ok((await proof.textContent()).includes(receipt));assert.ok((await proof.textContent()).includes(excerpt));assert.equal(await proof.locator('a[href*="revision='+pub.revision+'"]').count(),1);
  await page.getByRole('button',{name:'读取候选修订历史',exact:true}).click();await page.locator('[data-candidate-history-list] [data-candidate-proof]').filter({hasText:receipt}).waitFor();
 });
 assert.equal(results.filter(r=>r.status==='fail').length,0,JSON.stringify(results));
}finally{await workbench?.context.close().catch(()=>{});await runtime?.stop();await writeFile(join(evidence,'review-results.json'),JSON.stringify({date:'2026-12-04',evidence_kind:'actual local API/SQLite/native drafts/Edge390px; one deliberately false HTTP success fixture; no model/provider calls',results},null,2));assert.ok(root.startsWith(prefix));await rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
