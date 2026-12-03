import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {browserExecutable} from '../../apps/desktop/runtime.mjs';
// Deliberate UI protocol fixture; no real provider, auth, business or delivery evidence.
const server=createServer(async(req,res)=>{if(['/conversations.js','/conversation-model.js','/decisions.js'].includes(req.url)){res.setHeader('Content-Type','text/javascript');res.end(await readFile(new URL('../../apps/web/src'+req.url,import.meta.url)));}else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><html lang="zh-CN"><body><main id="main"></main></body></html>');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;const results=[];
try{
 browser=await chromium.launch({executablePath:browserExecutable(),headless:true,chromiumSandbox:true});const page=await browser.newPage();page.setDefaultTimeout(5000);await page.goto('http://127.0.0.1:'+server.address().port);
 await page.evaluate(async()=>{
  const {createConversations}=await import('/conversations.js'),sid='fixture-session',ticket={id:'fixture-ticket',session_id:sid,assignee:{kind:'agent',id:'fixture-agent'}},caps={turn_start:false,provider_reply:true,history_read:true,events_read:true},s={id:sid,agent_id:'fixture-agent',binding_mode:'managed',thread_id:'fixture-thread',writer_state:'held',provider_auth:'authenticated',runtime:'waiting_input',capabilities:caps},r={id:'fixture-request',etag:'v1',provider_request_id:'0',thread_id:s.thread_id,turn_id:'fixture-turn',kind:'user_input',summary:'UI fixture question',questions:[{id:'q',prompt:'Fixture answer',options:[]}]},saved=new Map();window.fixtureCalls=[];
  const api={read:async path=>({data:path.includes('/decisions?')?[]:path.includes('/capabilities')?caps:path.includes('/history?')?[]:path.includes('/requests?')?[r]:path==='/local/codex/auth'?{connected:true,provider_auth:'authenticated'}:path.startsWith('/tickets/')?ticket:s,page:{next_cursor:null}}),operation:(method,path,body,etag)=>({method,path,body:JSON.stringify(body),etag,key:crypto.randomUUID()}),send:async operation=>{window.fixtureCalls.push(JSON.stringify(operation));if(window.fixtureCalls.length===1)throw Object.assign(Error('DELIVERY_UNKNOWN'),{code:'DELIVERY_UNKNOWN'});return {data:{status:'unknown'}};}};
  const view={parent:ticket,project:{id:'fixture-project'},sessions:[s],agents:[{id:'fixture-agent',name:'Fixture'}]},ui=createConversations({api,drafts:{get:key=>saved.get(key),set:async(key,value)=>{saved.set(key,value);}},message:e=>e.message,onUnauthorized:()=>{throw Error('UNEXPECTED_AUTH');}});document.querySelector('#main').innerHTML=ui.render(view);ui.activate(view);window.fixtureUI=ui;
 });
 await page.getByLabel('Fixture answer',{exact:true}).fill('保留原回答');await page.getByRole('button',{name:'提交原问题回答',exact:true}).click();
 await page.getByRole('button',{name:'用原请求核对回答结果',exact:true}).waitFor();
 assert.equal(await page.getByLabel('Fixture answer',{exact:true}).inputValue(),'保留原回答');await page.getByRole('button',{name:'用原请求核对回答结果',exact:true}).click();await page.waitForFunction(()=>window.fixtureCalls.length===2);
 const calls=await page.evaluate(()=>window.fixtureCalls);assert.equal(calls[0],calls[1]);assert.ok(JSON.parse(calls[0]).path.endsWith('/requests/fixture-request/reply'));
 results.push({scenario:'Existing provider question immediately exposes original-operation retry after unknown delivery without reload',status:'pass',observed:'UI fixture: same key/body/ETag, original answer retained, no ordinary prompt fallback'});
 console.log('PASS provider reply unknown retry UI fixture');
}finally{await browser?.close();await new Promise(r=>server.close(r));await writeFile(new URL('./evidence/reply-ui-results.json',import.meta.url),JSON.stringify({date:'2026-12-02',evidence_kind:'synthetic UI protocol fixture; not live provider acceptance',results},null,2));}
