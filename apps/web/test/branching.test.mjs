import {splitChildren} from '../src/executions.js';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {branchingPanel,createBranchingUI,resultRecords} from '../src/branching.js';
import {cardPatch,editorValues} from '../src/card-editor.js';
test('code integration panel presents explicit preparation and verification while read-only views expose no mutation form',()=>{const c={id:'<task>',etag:'"v1"',type:'code'};const html=branchingPanel(c);assert.ok(html.includes('integration')||html.includes('分支'));assert.ok(html.includes('value="prepare"'));assert.ok(html.includes('value="verify"'));assert.ok(!html.includes('data-ticket="<task>"'));assert.ok(!branchingPanel(c,true).includes('data-branch-form'));assert.ok(!branchingPanel({...c,type:'general'}).includes('value="prepare"'));});
test('editing a subproject branch preserves unrelated requirement text and stable acceptance IDs',()=>{const c={title:'Work',work_branch:'dev.old',priority:'P2',tags:[],node_id:null,definition:{description:'Keep',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]}};const before=editorValues(c),after={...before,work_branch:'dev.new'};assert.deepEqual(cardPatch(after,before,c),{work_branch:'dev.new'});assert.equal(c.definition.acceptance[0].id,'AC');});

test('loading a persisted ambiguous operation exposes retry after a page reload',async()=>{
 const listeners=new Map(),old=globalThis.document;globalThis.document={addEventListener:(name,fn)=>listeners.set(name,fn)};
 try{const retry={hidden:true},status={},panel={dataset:{ticket:'ticket'},querySelector:selector=>selector==='[data-branch-retry]'?retry:status},pending={path:'/tickets/ticket/pull-request',key:'original'};
  createBranchingUI({api:{read:async path=>({data:path.endsWith('pull-requests')?[]:{target:null,receipt:null}})},drafts:{get:()=>JSON.stringify({pending})},message:e=>e.message});listeners.get('click')({target:{closest:selector=>selector==='[data-branch-panel]'?panel:selector==='[data-branch-refresh]'?{}:null}});await new Promise(resolve=>setImmediate(resolve));assert.equal(retry.hidden,false);
 }finally{globalThis.document=old;}
});

test('PR readback renders recorded checks and issues without interpreting submitted HTML',()=>{const html=resultRecords({receipt:null},[{url:'https://example.invalid/pr/1',state:'merged',summary:'<script>unsafe</script>',tests:[{command:'npm test',result:'pass',evidence:'All passed'}],remaining:['Follow up']}]);assert.match(html,/npm test/);assert.match(html,/All passed/);assert.match(html,/Follow up/);assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));});

test('imported non-HTTPS result URLs cannot become executable links',()=>{assert.ok(!resultRecords({receipt:null},[{url:'javascript:alert(1)',state:'open',summary:'Imported',tests:[],remaining:[]}]).includes('href="javascript:'));});

test('a title-only split sends an empty acceptance list rather than a fabricated blank criterion',()=>{const children=splitChildren({title1:'New todo',title2:'   '},{type:'general',priority:'P2',completion_gate:'work_completed',definition:{scope:['Keep'],acceptance:[{id:'old',text:'Parent criterion',required:true}]}});assert.equal(children.length,1);assert.equal(children[0].definition.description,'');assert.deepEqual(children[0].definition.acceptance,[]);assert.deepEqual(children[0].definition.scope,['Keep']);});
