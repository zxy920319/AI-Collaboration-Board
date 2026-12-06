import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as guidance from '../guidance.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('startup guidance is bilingual before stored locale is available and never echoes paths or inherited error names',()=>{
 assert.equal(typeof guidance.startupGuidance,'function');
 const missing=guidance.startupGuidance(Error('TOKEN_PEPPER_MISSING'));assert.ok(missing.includes('原本机登录密钥缺失'));assert.ok(missing.includes('original local sign-in key is missing'));assert.ok(missing.includes('do not repeatedly recreate'));
 const fallback=guidance.startupGuidance(Error('C:\\private\\secret-directory'));assert.ok(fallback.includes('无法启动工作台'));assert.ok(fallback.includes('Unable to start the workbench'));assert.ok(!fallback.includes('secret-directory'));assert.equal(guidance.startupGuidance(Error('constructor')),fallback);
 assert.ok(guidance.startupGuidance(Error('UNSUPPORTED_SCHEMA')).includes('newer application version'));
});
test('real launcher reports both languages on pre-storage startup failure without starting a browser',()=>{
 let failure;try{execFileSync(process.execPath,[fileURLToPath(new URL('../launch.mjs',import.meta.url))],{env:{...process.env,HOST:'invalid-owned-test-host'},encoding:'utf8',windowsHide:true,stdio:'pipe'});}catch(error){failure=error;}
 assert.equal(failure?.status,1);assert.ok(failure.stderr.includes('无法启动工作台'));assert.ok(failure.stderr.includes('Unable to start the workbench'));assert.ok(!failure.stderr.includes('invalid-owned-test-host'));
});
