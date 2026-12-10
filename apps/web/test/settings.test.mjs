import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderCodexSettings} from '../src/settings.js';
import {setLocale} from '../src/locale.js';
setLocale('en');
test('Codex settings offer one all-project consent without ports, profiles or credential fields',()=>{
 const html=renderCodexSettings({detected:true,connected:false,version:'0.167.0',needs_login:false,auth:'authenticated'});assert.match(html,/current and future projects/);assert.match(html,/type="checkbox"/);assert.match(html,/Connect Codex CLI/);assert.ok(!html.includes('type="password"'));assert.ok(!html.includes('localhost:'));
 const connected=renderCodexSettings({detected:true,connected:true,all_projects:true});assert.match(connected,/Disconnect/);
});

test('external CLI login instructions start with codex login rather than an unissued device webpage',()=>{
 const html=renderCodexSettings({needs_login:true,detected:true,connected:false});assert.match(html,/codex login/);assert.match(html,/data-codex-action="login"/);assert.ok(!html.includes('deviceauth'));
});
