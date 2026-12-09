import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCodexConnectionNative} from '../../../packages/native-runtime/codex.mjs';
test('native connection writes an encrypted versioned profile and restores it on transaction failure',t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-connect-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const template=join(root,'template.md');writeFileSync(template,'---\nname: witchup-codex\ndescription: Use Witchup\n---\n{{NODE}} {{CLI}}');
 const native=createCodexConnectionNative({profileDirectory:join(root,'profile'),skillDirectory:join(root,'skills','witchup-codex'),sourcePath:template,nodeBinary:'C:/Runtime/node.exe',cliEntry:'C:/Witchup/cli.mjs',protect:b=>Buffer.from(b.toString('base64'))});
 native.installSkill();const rollback=native.saveAuthorization({agentId:'first',credential:'acb_'+'a'.repeat(64)});const file=join(root,'profile','credential.dpapi');assert.ok(!readFileSync(file,'utf8').includes('acb_'));const first=readFileSync(file);native.saveAuthorization({agentId:'second',credential:'acb_'+'b'.repeat(64)})();assert.deepEqual(readFileSync(file),first);assert.equal(JSON.parse(Buffer.from(first.toString(),'base64')).version,2);
 const skill=join(root,'skills','witchup-codex','SKILL.md');writeFileSync(skill,'User custom changes');assert.throws(()=>native.installSkill(),/CODEX_SKILL_MODIFIED/);assert.equal(readFileSync(skill,'utf8'),'User custom changes');rollback();
});
