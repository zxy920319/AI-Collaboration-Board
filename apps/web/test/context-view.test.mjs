import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as context from '../src/context.js';
import {setLocale} from '../src/locale.js';

const definition={description:'任务定义 <literal> / Original',scope:['范围 / Original scope'],out_of_scope:['不在范围 / Original exclusion'],acceptance:[{id:'AC-原始',text:'必需 / Original criterion',required:true}]};
const snapshot={snapshot_id:'owned-snapshot',snapshot_sha256:'a'.repeat(64),content:{ticket:{task_version:3,definition},instruction:{revision:2,body:'已发布 Instructions <literal>\nOriginal instructions'},ancestors:[{ticket_id:'owned-parent',task_version:4,definition}],specs:[{id:'original-spec',revision:7,body:'完整 JSON 快照 / Original Spec <literal>'}],repository:{configuration_revision:5,canonical_url:'https://example.invalid/original',integration_branch:'原始分支'},dependencies:[],tool_manifest:{revision:1},reference_ids:['original-reference']}};
test('context snapshot labels switch while published source bytes, IDs and snapshot identity remain unchanged',()=>{
 assert.equal(typeof context.contextSnapshot,'function');const before=JSON.stringify(snapshot);setLocale('en');const en=context.contextSnapshot(snapshot);
 for(const copy of ['First read','Task definition v3','Scope:','Required','Ancestor constraints','Level 1','Published Instructions v2','Repository configuration v5','Full JSON snapshot'])assert.ok(en.includes(copy),copy);
 for(const original of ['任务定义 &lt;literal&gt; / Original','必需 / Original criterion','已发布 Instructions &lt;literal&gt;\nOriginal instructions','完整 JSON 快照 / Original Spec &lt;literal&gt;','原始分支','AC-原始','data-snapshot-id="owned-snapshot"',snapshot.snapshot_sha256])assert.ok(en.includes(original),original);
 setLocale('zh-CN');assert.ok(context.contextSnapshot(snapshot).includes('首次读取'));assert.equal(JSON.stringify(snapshot),before);
});
test('context comparison localizes section names without mutating either snapshot',()=>{
 assert.equal(typeof context.contextSnapshot,'function');const previous=structuredClone(snapshot),next=structuredClone(snapshot);next.snapshot_sha256='b'.repeat(64);next.content.instruction.body+='\nNew original';const before=JSON.stringify({previous,next});setLocale('en');assert.ok(context.contextSnapshot(next,previous).includes('Changed since last read: Project Instructions'));assert.ok(context.contextSnapshot(previous,previous).includes('Same as last read'));setLocale('zh-CN');assert.ok(context.contextSnapshot(next,previous).includes('较上次读取变更：项目 Instructions'));assert.equal(JSON.stringify({previous,next}),before);
});
test('context entry exposes translated read-only guidance and no read action for archived scope',()=>{
 assert.equal(typeof context.contextPanel,'function');setLocale('en');const html=context.contextPanel({id:'owned-task'},false);assert.ok(html.includes('aria-label="Authoritative context"'));assert.ok(html.includes('Read current context'));assert.ok(html.includes('data-context-read="owned-task"'));assert.ok(!context.contextPanel({id:'owned-task'},true).includes('data-context-read'));assert.equal(context.contextPanel(null,false),'');setLocale('zh-CN');assert.ok(context.contextPanel({id:'owned-task'},false).includes('权威上下文'));
});
