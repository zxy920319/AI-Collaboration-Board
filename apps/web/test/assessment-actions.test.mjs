import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderAssessmentActions,renderOwnerAcceptance} from '../src/assessment-actions.js';
import {setLocale} from '../src/locale.js';
setLocale('en');
test('user exception controls remain explicit and disabled on closed tickets',()=>{
 const html=renderAssessmentActions({state:'in_progress'});assert.match(html,/Waive criteria/);assert.match(html,/Close unfinished ticket/);assert.ok(!html.includes('Stop Codex'));
 assert.match(renderAssessmentActions({state:'cancelled'}),/disabled/);
});

test('human and parent acceptance have an explicit action with current outcome preview',()=>{
 const html=renderOwnerAcceptance({state:'in_progress',has_children:false,definition:{acceptance:[{verification:'human'}]}},{completion_candidate:{execution_id:'exact-execution'}});assert.match(html,/data-assessment-action="accept"/);assert.equal(renderOwnerAcceptance({state:'done',has_children:true},{}),'');
});
