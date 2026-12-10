import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderAssessment} from '../src/assessment.js';
import {setLocale} from '../src/locale.js';
setLocale('en');
const ticket={id:'owned',state:'in_progress'};
const assessment={required:5,passed:3,waived:1,criteria:[{id:'A',text:'Proof <script>',required:true,status:'pass',evidence:'Commit proof',session_id:'source-session'}],remaining_gates:['MERGE_CONFIRMATION_REQUIRED'],disposition:'active'};
test('native labelled progress counts only passed required criteria and keeps waivers and merge distinct',()=>{
 const html=renderAssessment(ticket,assessment);assert.match(html,/<progress[^>]+value="3"[^>]+max="5"/);assert.match(html,/label[^>]+for=/);assert.match(html,/3 \/ 5/);assert.match(html,/1 waived/);assert.match(html,/merge/i);assert.ok(!html.includes('<script>'));assert.match(html,/source-session/);
});
test('zero criteria and user-closed unfinished tickets never imply accepted success',()=>{
 const zero=renderAssessment(ticket,{...assessment,required:0,passed:0});assert.ok(!zero.includes('100%'));assert.ok(!zero.includes('<progress'));
 const closed=renderAssessment({...ticket,state:'cancelled'},{...assessment,disposition:'user_closed',user_close:{reason:'User stopped scope'}});assert.match(closed,/Closed by user/);assert.match(closed,/3 \/ 5/);assert.match(closed,/User stopped scope/);
});
