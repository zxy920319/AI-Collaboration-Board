import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as decisions from '../src/decisions.js';
import {setLocale} from '../src/locale.js';

test('decision controls distinguish save-only, explicit handback and checking the original pending request in both locales',()=>{
 assert.equal(typeof decisions.decisionPanel,'function');setLocale('en');const html=decisions.decisionPanel();
 for(const text of ['Decisions and reliable handback','Save decision only','Save and hand back to original session','Check original request result','Read latest context for review','Saving alone sends no message'])assert.ok(html.includes(text),text);
 setLocale('zh-CN');assert.ok(decisions.decisionPanel().includes('仅保存决定'));
});
test('unknown decision offers read-only reconciliation, definite unsent offers explicit retry, acceptance never implies completion',()=>{
 assert.equal(typeof decisions.decisionEntry,'function');setLocale('en');
 const original={id:'owned-decision',version:7,status:'saved',delivery_status:'unknown',delivery_id:'original-delivery',session_id:'original-session',needs_attention:true,created_at:'2026-12-05T12:00:00Z',body:'原始决定 <script>\r\n Original'};const before=JSON.stringify(original);
 const unknown=decisions.decisionEntry(original);assert.ok(unknown.includes('Read-only reconciliation; no send'));assert.ok(!unknown.includes('data-decision="retry"'));assert.ok(!unknown.includes('data-decision="send"'));assert.ok(!unknown.includes(original.body),'source body belongs in textContent');
 const failed=decisions.decisionEntry({...original,delivery_status:'failed'});assert.ok(failed.includes('Explicitly retry unsent decision'));assert.ok(!failed.includes('data-decision="reconcile"'));
 assert.ok(decisions.decisionEntry({...original,delivery_status:'accepted'}).includes('does not mean understanding or task completion'));assert.equal(JSON.stringify(original),before);
 setLocale('zh-CN');assert.ok(decisions.decisionEntry(original).includes('只读对账，不发送'));
});
