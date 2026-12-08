import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApi} from '../src/api.js';
import {createLocaleController} from '../src/locale-controller.js';
import {getLocale} from '../src/locale.js';
const app=locale=>({contract_version:'0.14',lifecycle:'ready',storage:'sqlite',installation:'development',update_state:'unsupported',platform:'windows',data_directory_label:'Application data',locale,etag:'"local-'+locale+'"',capabilities:{embedded_chat:false,start_turn:false,steer_turn:false,provider_approval:false,desktop_thread_link:false,native_directory_picker:false,backup:true}});
test('locale unknown result keeps its original operation and exact retry while original unsent source stays unchanged',async()=>{
 let server=app('zh-CN'),lost=true,flushes=0;const calls=[],source=JSON.stringify({pending:{path:'/sessions/original/send',body:'保存决定 mixed source\r\n',key:'original-user-key'}}),api=createApi(async(url,options={})=>{if(url.endsWith('/auth/csrf'))return Response.json({data:{csrf_token:'owned'}});if(url.endsWith('/local/app'))return Response.json({data:server});calls.push({body:options.body,key:options.headers['Idempotency-Key'],etag:options.headers['If-Match']});const response=app('en');server=response;if(lost){lost=false;throw Error('response lost');}server=app('zh-CN');return Response.json({data:response,meta:{replayed:true}});}),controller=createLocaleController({api,flushDrafts:async()=>{flushes++;}});await controller.load();await assert.rejects(controller.choose('en'),e=>e.code==='DELIVERY_UNKNOWN');const pending=controller.pending();assert.equal(pending.path,'/local/preferences');await assert.rejects(controller.choose('en'),/LOCALE_RECONCILIATION_REQUIRED/);await controller.reconcile();assert.equal(controller.pending(),null);assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);assert.equal(getLocale(),'zh-CN','authoritative GET preserves another window committed preference after old receipt');assert.equal(flushes,2);assert.equal(source,JSON.stringify({pending:{path:'/sessions/original/send',body:'保存决定 mixed source\r\n',key:'original-user-key'}}));
});
test('failed draft flush sends no preference, and a definitive stale version refreshes without overwriting the newer preference',async()=>{
 let writes=0,server=app('en');const api=createApi(async(url,options={})=>{if(url.endsWith('/auth/csrf'))return Response.json({data:{csrf_token:'owned'}});if(url.endsWith('/local/app'))return Response.json({data:server});writes++;return Response.json({error:{code:'VERSION_MISMATCH'}},{status:412});});const failed=createLocaleController({api,flushDrafts:async()=>{throw Error('OWNED_DRAFT_FLUSH_FAILED');}});await failed.load();await assert.rejects(failed.choose('zh-CN'),/OWNED_DRAFT_FLUSH_FAILED/);assert.equal(writes,0);assert.equal(failed.pending(),null);const controller=createLocaleController({api});await controller.load();await assert.rejects(controller.choose('zh-CN'),e=>e.code==='VERSION_MISMATCH');assert.equal(controller.pending(),null);assert.equal(getLocale(),'en');assert.equal(writes,1);
});
test('a late read begun before an explicit language choice cannot overwrite the committed preference',async()=>{
 let server=app('en'),release,delay=false;const calls=[],api={read:async()=>delay?(delay=false,await new Promise(resolve=>{release=resolve;})):{data:server},send:async operation=>{calls.push(operation);server=app(JSON.parse(operation.body).locale);return {data:server};}},controller=createLocaleController({api});await controller.load();delay=true;const stale=controller.load();await controller.choose('zh-CN');assert.equal(controller.current().locale,'zh-CN');release({data:app('en')});await stale;assert.equal(controller.current().locale,'zh-CN');assert.equal(getLocale(),'zh-CN');assert.equal(calls.length,1);
});
test('initial overlapping reads converge on the latest issued observation instead of accepting an older response',async()=>{
 const releases=[];const controller=createLocaleController({api:{read:()=>new Promise(resolve=>releases.push(resolve))}}),first=controller.load(),latest=controller.load();releases[1]({data:app('en')});await latest;releases[0]({data:app('zh-CN')});await first;assert.equal(controller.current().locale,'en');assert.equal(getLocale(),'en');
});
test('a superseded first-start observation waits for the current read when no preference has been accepted yet',async()=>{
 const releases=[];const controller=createLocaleController({api:{read:()=>new Promise(resolve=>releases.push(resolve))}}),first=controller.load(),latest=controller.load();releases[0]({data:app('zh-CN')});await Promise.resolve();assert.equal(controller.current(),null);releases[1]({data:app('en')});const values=await Promise.all([first,latest]);assert.deepEqual(values.map(v=>v.locale),['en','en']);assert.equal(controller.current().locale,'en');
});

test('an old replay receipt cannot repaint a stale locale when the authoritative read fails',async()=>{
 let reads=0;
 const api={read:async()=>{if(++reads>1)throw Error('READ_FAILED');return {data:app('en')};},send:async()=>({data:app('zh-CN'),meta:{replayed:true}})};
 const controller=createLocaleController({api});await controller.load();
 await assert.rejects(controller.choose('zh-CN'),/READ_FAILED/);
 assert.equal(getLocale(),'en');assert.equal(controller.current().locale,'en');
});
