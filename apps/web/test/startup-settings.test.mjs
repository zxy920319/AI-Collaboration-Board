import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderStartupSettings} from '../src/settings.js';
import {setLocale} from '../src/locale.js';
setLocale('en');
test('login startup setting is a labelled native checkbox and unavailable or user-owned config is read-only',()=>{
 const html=renderStartupSettings({available:true,enabled:true,managed:true});assert.match(html,/type="checkbox"/);assert.match(html,/checked/);assert.match(html,/Start Witchup when I sign in/);assert.ok(!html.includes('disabled'));
 assert.match(renderStartupSettings({available:false,enabled:false,managed:false}),/disabled/);assert.match(renderStartupSettings({available:true,enabled:true,managed:false}),/disabled/);
});
