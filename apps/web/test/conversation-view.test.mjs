import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as conversation from '../src/conversations.js';
import {setLocale} from '../src/locale.js';
test('external sessions never enter conversation selection even when assigned or first',()=>{
 const external={id:'external-session',agent_id:'external-agent',provider:'external'};
 const codex={id:'codex-session',agent_id:'codex-agent',provider:'codex'};
 const view={parent:{id:'ticket',session_id:external.id},project:{id:'project'},sessions:[external,codex],agents:[]};
 const html=conversation.conversationPanel(view,'http://127.0.0.1/?conversation=external-session');
 assert.ok(!html.includes('value="external-session"'));
 assert.ok(!html.includes('value="codex-session" selected'));
 const assigned=conversation.conversationPanel(view,'http://127.0.0.1/');assert.ok(!assigned.includes('value="codex-session" selected'));
 const explicit=conversation.conversationPanel(view,'http://127.0.0.1/?conversation=codex-session');assert.ok(explicit.includes('value="codex-session" selected'));
 const empty=conversation.conversationPanel({...view,sessions:[external]},'http://127.0.0.1/');
 assert.ok(!empty.includes('value="external-session"'));
});
test('conversation controls translate independently from original session names and preserve explicit send and read-only history qualifications',()=>{
 assert.equal(typeof conversation.conversationPanel,'function');setLocale('en');const view={parent:{id:'ticket'},project:{id:'project'},sessions:[{id:'session',agent_id:'agent'}],agents:[{id:'agent',name:'核对本机对话 <literal> / Original'}]};const html=conversation.conversationPanel(view,'http://127.0.0.1/projects/project/tickets/ticket?pane=chat');
 for(const text of ['Codex conversation','Check local conversation','Sync original history (no message)','Message for current task','Send and start a turn','核对本机对话 &lt;literal&gt; / Original'])assert.ok(html.includes(text),text);
 setLocale('zh-CN');assert.ok(conversation.conversationPanel(view,'http://127.0.0.1/').includes('给当前任务的消息'));
});
test('provider questions retain original prompts/options/answers and request identity while only interface controls change language',()=>{
 assert.equal(typeof conversation.providerRequest,'function');setLocale('en');const r={id:'owned-request',provider_request_id:'original-request',thread_id:'original-thread',turn_id:'original-turn',kind:'user_input',summary:'仅批准这一次 <source>',questions:[{id:'q',prompt:'提交原问题回答 / Original prompt',options:['拒绝这次操作','Original choice']}]},saved={values:{q:'原回答 <literal>'},pending:{key:'original-key',body:'original-body'}};const before=JSON.stringify({r,saved}),html=conversation.providerRequest(r,saved);
 for(const text of ['Codex is asking','Submit original answer','Check original answer result','original-request','提交原问题回答 / Original prompt','拒绝这次操作','原回答 &lt;literal&gt;','fieldset disabled'])assert.ok(html.includes(text),text);assert.equal(JSON.stringify({r,saved}),before);
});
test('approval never grants ongoing permission and read-only or incomplete operations remain unapprovable in both locales',()=>{
 assert.equal(typeof conversation.providerRequest,'function');const r={id:'r',kind:'approval',summary:'Operation source',can_approve:false,approval_unavailable_reason:'DIRECTORY_READ_ONLY'},saved={values:{}};setLocale('en');let html=conversation.providerRequest(r,saved);for(const text of ['Operation approval · This time only','Approve only this time','Reject this operation','read-only permission','value="approve_once" disabled'])assert.ok(html.includes(text),text);assert.ok(conversation.providerRequest({...r,approval_unavailable_reason:'UNKNOWN'},saved).includes('ongoing permission'));setLocale('zh-CN');assert.ok(conversation.providerRequest(r,saved).includes('此目录只有只读授权'));
});
test('only known conversation error codes translate and unknown provider text remains the supplied fallback',()=>{
 setLocale('en');assert.ok(conversation.conversationError({code:'DELIVERY_UNKNOWN'},()=>{throw Error('known code needs no source fallback');}).includes('no automatic resend'));
 for(const code of ['constructor','__proto__','UNKNOWN'])assert.equal(conversation.conversationError({code},()=> '原始错误 <literal>'),'原始错误 <literal>');
 setLocale('zh-CN');assert.ok(conversation.conversationError({code:'DIRECTORY_SCOPE_UNVERIFIED'},()=> '').includes('发送和回答能力已关闭'));
});

test('reply outcome history is discoverable in both locales after opening a conversation',()=>{
 const view={parent:{id:'ticket'},project:{id:'project'},sessions:[],agents:[]};
 for(const [locale,label]of [['en','Approval and answer history'],['zh-CN','审批与回答记录']]){
  setLocale(locale);
  const html=conversation.conversationPanel(view,'http://127.0.0.1/');
  assert.ok(html.includes('class="conversation-reply-history" aria-label="'+label+'"'));
 }
 setLocale('en');
});
