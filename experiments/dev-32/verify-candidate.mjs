import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
const packageRoot=resolve(process.argv[2]);
const evidence=resolve(process.argv[3]??'experiments/dev-32/evidence');await mkdir(evidence,{recursive:true});
const {startRuntime,openWorkbench}=await import(pathToFileURL(join(packageRoot,'apps/desktop/runtime.mjs')));
const manifest=JSON.parse(await readFile(join(packageRoot,'package-manifest.json'),'utf8'));
assert.equal(process.version,manifest.node);
const directory=await mkdtemp(join(tmpdir(),'candidate-smoke-'));
const report={package_directory:packageRoot,version:manifest.version,source_commit:manifest.source_commit,source_dirty:manifest.source_dirty,runtime:process.version,runtime_executable:process.execPath,bundled_runtime_used:resolve(process.execPath)===join(packageRoot,'runtime/node.exe'),platform:process.platform,checks:[],real_provider:'not_evaluated_by_this_script',real_installation:'not_evaluated_by_this_script'};
let runtime,workbench;
try{
 runtime=await startRuntime({dataDirectory:directory});
 workbench=await openWorkbench(runtime,{dataDirectory:directory,headless:true});
 const page=workbench.page;
 await page.waitForSelector('#main');
 report.checks.push('candidate code and production dependencies start actual local workbench using recorded runtime executable');
 const project=await page.evaluate(async()=>{
  const nonce=await (await fetch('/api/v1/auth/csrf')).json();
  const send=async(path,body,etag)=>{
   const response=await fetch('/api/v1'+path,{method:path.endsWith('/instruction')?'PATCH':'POST',headers:{'content-type':'application/json','x-csrf-token':nonce.data.csrf_token,'idempotency-key':crypto.randomUUID(),...(etag?{'if-match':etag}:{})},body:JSON.stringify(body)});
   const result=await response.json();if(!response.ok)throw Error(JSON.stringify(result));return result.data;
  };
  const p=await send('/projects',{name:'Candidate controlled check',key:'CANDIDATE',default_ticket_type:'general'});
  const a=await send('/agents',{name:'Controlled history'});
  const session=await send('/projects/'+p.id+'/sessions',{agent_id:a.id,provider:'codex',binding_mode:'managed',directory_grant_id:null});
  const ticket=await send('/projects/'+p.id+'/tickets',{title:'Original task',type:'general',definition:{description:'Candidate body',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'});
  return {p,session,ticket};
 });
 await page.route('**/api/v1/sessions/'+project.session.id+'/reply-history?*',route=>route.fulfill({json:{data:[{id:'fixture',created_at:'2026-12-07T12:00:00.000Z',summary:'Controlled failed approval',decision:'approve_once',answers:[],status:'unknown'},{id:'answer',created_at:'2026-12-07T12:00:00.000Z',summary:'Controlled answer',decision:'answer',answers:[{question_id:'original',value:'Keep original <text>'}],status:'unknown'},...Array.from({length:18},(_,index)=>({id:'extra-'+index,created_at:'2026-12-07T12:00:00.000Z',summary:'Controlled history',decision:'reject',answers:[],status:'unknown'}))].map((record,index)=>({provider_request_id:'controlled-request-'+index,thread_id:'controlled-thread',turn_id:'controlled-turn',questions:record.id==='answer'?[{id:'original',prompt:'Original preserved question',options:[]}]:[],operation_display:record.id==='fixture'?'Write-Output CONTROLLED-ORIGINAL':null,local_write_recorded:record.id==='fixture',...record})),page:{next_cursor:'controlled-older'}}}));
 await page.goto(runtime.origin+'/projects/'+project.p.id+'/tickets/'+project.ticket.id+'?pane=chat&conversation='+project.session.id);
 await page.waitForSelector('.conversation-reply-history article');
 const historyText=await page.locator('.conversation-reply-history').innerText();
 for(const original of ['Keep original <text>','Original preserved question','CONTROLLED-ORIGINAL','controlled-request-0'])assert.ok(historyText.includes(original),original);
 assert.equal(await page.locator('.conversation-reply-history form,.conversation-reply-history button[value="approve_once"]').count(),0);
 report.checks.push('actual conversation renders controlled unknown approvals and exact answers without an approval form');
 const historyOlder=page.locator('.conversation-reply-history button').first();await historyOlder.focus();await page.waitForTimeout(2300);assert.equal(await historyOlder.evaluate(node=>node===document.activeElement),true);report.checks.push('unchanged history polling preserves keyboard focus on older records');
 const visible=await page.evaluate(async()=>{
  const {attentionPanel}=await import('/attention.js');
  const host=document.createElement('section');host.innerHTML=attentionPanel({filters:{}});document.body.append(host);
  const status=host.querySelector('[data-attention-status]');status.textContent='Controlled read failure';
  return !host.querySelector('details').open&&status.getClientRects().length>0&&!status.closest('details');
 });
 assert.equal(visible,true);report.checks.push('attention error visible with details collapsed in actual browser');
 const validation=await page.evaluate(async()=>{
  const {installValidationFeedback}=await import('/accessibility.js');
  const host=document.createElement('section');host.innerHTML='<label>Confirm <input type="checkbox" required id="repeat-check"></label>';document.body.append(host);
  const dispose=installValidationFeedback(document),input=host.querySelector('input');
  input.dispatchEvent(new Event('invalid'));const first=host.querySelector('[role="alert"]').textContent;
  input.dispatchEvent(new Event('invalid'));const node=host.querySelector('[role="alert"]');
  const result={stable:first===node.textContent,outside:!node.closest('label')};dispose();return result;
 });
 assert.deepEqual(validation,{stable:true,outside:true});report.checks.push('repeated checkbox validation keeps its original label and stable error message');
 await page.screenshot({path:join(evidence,'candidate-controlled-history.png'),fullPage:true});
 await workbench.context.close();workbench=null;await runtime.stop();runtime=null;
 runtime=await startRuntime({dataDirectory:directory});workbench=await openWorkbench(runtime,{dataDirectory:directory,headless:true});
 await workbench.page.waitForSelector('#main');
 const projects=await workbench.page.evaluate(async()=>await (await fetch('/api/v1/projects')).json());
 assert.ok(projects.data.some(p=>p.id===project.p.id));report.checks.push('actual candidate shutdown and restart retain created project');
 report.result='pass';
}finally{
 await workbench?.context.close();await runtime?.stop();
 await writeFile(join(evidence,'candidate-smoke.json'),JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify(report));
