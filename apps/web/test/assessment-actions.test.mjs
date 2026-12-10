import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderAssessmentActions} from '../src/assessment-actions.js';
import {setLocale} from '../src/locale.js';
setLocale('en');
test('user exception controls remain explicit and disabled on closed tickets',()=>{
 const html=renderAssessmentActions({state:'in_progress'});assert.match(html,/Waive criteria/);assert.match(html,/Close unfinished ticket/);assert.ok(!html.includes('Stop Codex'));
 assert.match(renderAssessmentActions({state:'cancelled'}),/disabled/);
});
