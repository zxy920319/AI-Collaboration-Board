import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {startRuntime,openWorkbench} from '../../apps/desktop/runtime.mjs';
const root=await mkdtemp(join(resolve('tmp'),'board-loading-race-')),output=resolve(process.argv[2]??'experiments/dev-32/evidence/board-loading-race');
await mkdir(output,{recursive:true});let runtime,workbench;
const report={date:'2026-12-07',scenario:'Older page-two summary response completes before latest page-three response',result:'running',cards:250};
try{
 runtime=await startRuntime({dataDirectory:join(root,'data')});workbench=await openWorkbench(runtime,{dataDirectory:join(root,'data'),profileDirectory:join(root,'profile'),headless:true});const page=workbench.page;page.setDefaultTimeout(15000);
 await page.getByRole('button',{name:'＋ 创建项目',exact:true}).first().waitFor();
 const read=async path=>(await (await workbench.context.request.get(runtime.origin+'/api/v1'+path)).json()).data;
 async function write(path,body){const csrf=(await read('/auth/csrf')).csrf_token,r=await workbench.context.request.post(runtime.origin+'/api/v1'+path,{headers:{Origin:runtime.origin,'X-CSRF-Token':csrf,'Idempotency-Key':crypto.randomUUID()},data:body});assert.ok(r.ok(),await r.text());return (await r.json()).data;}
 const project=await write('/projects',{name:'Loading race',key:'LOADRACE',default_ticket_type:'general'}),cards=[];
 for(let i=0;i<250;i++)cards.push(await write('/projects/'+project.id+'/tickets',{title:'Race '+i,type:'general',definition:{description:'Actual body '+i,scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'}));
 // Stable peer positions produce an unambiguous three-page fixture.
 const {openStore}=await import('../../apps/api/dist/local/store.js');const inspection=openStore(join(root,'data','board.sqlite'));
 try{const update=inspection.db.prepare("UPDATE tickets SET position=?,record=json_set(record,'$.position',?,'$.row_version',ticket_revision+1) WHERE id=?");for(let i=0;i<cards.length;i++)update.run((i+1)*1024,(i+1)*1024,cards[i].id);}finally{inspection.close();}
 await page.goto(runtime.origin+'/projects/'+project.id);await page.waitForFunction(()=>document.querySelectorAll('.board-row').length===120&&!document.querySelector('#main').inert);
 const second=Promise.withResolvers(),third=Promise.withResolvers(),seenSecond=Promise.withResolvers(),seenThird=Promise.withResolvers();
 await page.route('**/ticket-index?**',async route=>{const ids=new URL(route.request().url()).searchParams.get('ids')?.split(',')??[];if(ids.includes(cards[120].id)){seenSecond.resolve();await second.promise;}if(ids.includes(cards[240].id)){seenThird.resolve();await third.promise;}await route.continue();});
 await page.locator('[data-board-page="1"]').click();await seenSecond.promise;
 await page.locator('[data-board-page="1"]').click();await seenThird.promise;
 second.resolve();await page.waitForResponse(response=>{const ids=new URL(response.url()).searchParams.get('ids')?.split(',')??[];return ids.includes(cards[220].id);});
 // Wait until page two's entire asynchronous batch chain settled, without releasing page three.
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 third.resolve();await page.waitForFunction(()=>document.querySelectorAll('.board-row').length===10&&document.querySelector('[data-board-page-label]').textContent.includes('3'));
 assert.deepEqual(await page.locator('.board-row').evaluateAll(rows=>rows.map(row=>row.dataset.cardId)),cards.slice(240).map(card=>card.id));
 report.result='pass';report.observed='Latest page3 has exactly10 correct rows after older page2 finishes first';
 await page.screenshot({path:join(output,'latest-page.png'),fullPage:true});
}catch(error){report.result='fail';report.error=error.message;throw error;}finally{await workbench?.context.close().catch(()=>{});await runtime?.stop();await writeFile(join(output,'result.json'),JSON.stringify(report,null,2)+'\n');assert.ok(root.startsWith(join(resolve('tmp'),'board-loading-race-')));await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
