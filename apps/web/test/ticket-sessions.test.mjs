import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderRelatedSessions,createTicketSessions} from '../src/ticket-sessions.js';
import {setLocale} from '../src/locale.js';
setLocale('en');
const data={data:[{id:'session-one',provider:'external',native_session_id:'native-one',original_cwd:'C:\\work',ticket_activity_at:'2026-12-10T12:00:00Z',availability:'unknown'}],total_count:3,page:{has_more:true,next_cursor:'next'}};
test('related external sessions use a bottom native disclosure with visible count and own-ticket activity',()=>{
 const html=renderRelatedSessions({parent:{id:'ticket'},relatedSessions:data});assert.match(html,/<details[^>]*>\s*<summary/);assert.match(html,/3 related sessions/);assert.match(html,/2026/);assert.match(html,/Codex CLI/);assert.match(html,/Open original/);assert.match(html,/Load more/);assert.ok(!html.includes('<aside'));assert.ok(!html.includes('position:fixed'));
});
test('disclosure preference is per ticket and data access remains paged',async()=>{
 const values=new Map([['witchup:related-sessions:ticket','open']]),calls=[];const controller=createTicketSessions({api:{read:async path=>{calls.push(path);return data;}},document:null,storage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)}});
 assert.match(controller.render({parent:{id:'ticket'},relatedSessions:data}),/<details[^>]* open/);assert.ok(!controller.render({parent:{id:'other'},relatedSessions:data}).includes(' open>'));
 await controller.read({id:'ticket'});assert.match(calls[0],/limit=20/);
});

test('last known participation is separate from original-session availability and unknown is explicit',()=>{
 for(const [state,label] of [['blocked','Blocked'],['completed','Completed'],['active','Participating'],[undefined,'Unknown']]){
  const html=renderRelatedSessions({parent:{id:'ticket'},relatedSessions:{...data,data:[{...data.data[0],ticket_execution_state:state,availability:'unavailable',unavailable_reason:'SESSION_RECORD_MISSING'}]}});
  assert.match(html,new RegExp('Last known participation: '+label));assert.match(html,/Codex no longer has this session record/);assert.ok(!html.includes('role="alert"'));
 }
});
