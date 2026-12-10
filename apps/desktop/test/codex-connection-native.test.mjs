import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCodexConnectionNative} from '../../../packages/native-runtime/codex.mjs';
test('native connection writes an encrypted versioned profile and restores it on transaction failure',t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-connect-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const template=join(root,'template.md');writeFileSync(template,'---\nname: witchup-codex\ndescription: Use Witchup\n---\n{{NODE}} {{CLI}}');
 const native=createCodexConnectionNative({profileDirectory:join(root,'profile'),skillDirectory:join(root,'skills','witchup-codex'),sourcePath:template,nodeBinary:'C:/Runtime/node.exe',cliEntry:'C:/Witchup/cli.mjs',protect:b=>Buffer.from(b.toString('base64'))});
 native.installSkill();const rollback=native.saveAuthorization({agentId:'first',credential:'acb_'+'a'.repeat(64)});const file=join(root,'profile','credential.dpapi');assert.ok(!readFileSync(file,'utf8').includes('acb_'));const first=readFileSync(file);native.saveAuthorization({agentId:'second',credential:'acb_'+'b'.repeat(64)})();assert.deepEqual(readFileSync(file),first);assert.equal(JSON.parse(Buffer.from(first.toString(),'base64')).version,2);
 const skill=join(root,'skills','witchup-codex','SKILL.md');writeFileSync(skill,'User custom changes');assert.throws(()=>native.installSkill(),/CODEX_SKILL_MODIFIED/);assert.equal(readFileSync(skill,'utf8'),'User custom changes');rollback();
});

test('managed Codex skill invokes the stable installed launcher rather than a version directory',t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-stable-skill-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const source=join(root,'source.md'),skillDirectory=join(root,'skill');writeFileSync(source,'{{WITCHUP}} context <UUID>');
 const native=createCodexConnectionNative({profileDirectory:join(root,'profile'),skillDirectory,sourcePath:source,nodeBinary:'C:/OldVersion/runtime/node.exe',cliEntry:'C:/OldVersion/apps/cli/dist/main.js',cliLauncher:join(root,'CLI.ps1')});native.installSkill();const text=readFileSync(join(skillDirectory,'SKILL.md'),'utf8');assert.ok(text.includes('-NoProfile -File'));assert.ok(text.includes('CLI.ps1'));assert.ok(!text.includes('OldVersion'));assert.equal(JSON.parse(readFileSync(join(skillDirectory,'.witchup-managed.json'),'utf8')).installation_root,root);
});

test('owned integration refresh and uninstall preserve modified files and other installations',t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-owned-skill-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const source=join(root,'source.md'),skillDirectory=join(root,'skill');writeFileSync(source,'{{WITCHUP}} old');
 const make=installation=>createCodexConnectionNative({profileDirectory:join(root,'profile'),skillDirectory,sourcePath:source,nodeBinary:process.execPath,cliEntry:'unused',cliLauncher:join(root,installation,'CLI.ps1')});
 const native=make('owner');assert.equal(native.refreshSkill(),false);native.installSkill();writeFileSync(source,'{{WITCHUP}} new');assert.equal(make('foreign').refreshSkill(),false);assert.throws(()=>make('foreign').installSkill(),/CODEX_SKILL_OWNED_BY_OTHER_INSTALLATION/);assert.equal(make('foreign').removeSkill(),false);assert.equal(native.refreshSkill(),true);assert.ok(readFileSync(join(skillDirectory,'SKILL.md'),'utf8').endsWith('new'));
 writeFileSync(join(skillDirectory,'SKILL.md'),'custom');assert.equal(native.refreshSkill(),false);assert.equal(native.removeSkill(),false);assert.equal(readFileSync(join(skillDirectory,'SKILL.md'),'utf8'),'custom');
 rmSync(join(skillDirectory,'SKILL.md'));native.installSkill();writeFileSync(join(skillDirectory,'user.md'),'keep');assert.equal(native.removeSkill(),true);assert.equal(existsSync(join(skillDirectory,'SKILL.md')),false);assert.equal(readFileSync(join(skillDirectory,'user.md'),'utf8'),'keep');
});

test('a recovered workspace cannot replace the selected installation global CLI authorization',t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-selected-workspace-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const profileDirectory=join(root,'profile'),sourcePath=join(root,'source.md'),skillDirectory=join(root,'skill'),cliLauncher=join(root,'CLI.ps1'),main=join(root,'main-data');writeFileSync(sourcePath,'{{WITCHUP}}');writeFileSync(join(root,'installation.json'),JSON.stringify({data_directory:main}));const make=data=>createCodexConnectionNative({profileDirectory,skillDirectory,sourcePath,nodeBinary:process.execPath,cliEntry:'unused',cliLauncher,env:{...process.env,WITCHUP_DATA_DIR:data},protect:b=>b});const native=make(main);native.saveAuthorization({agentId:'main',credential:'acb_'+'a'.repeat(64)});const before=readFileSync(join(profileDirectory,'credential.dpapi'));assert.throws(()=>make(join(root,'recovered-data')).saveAuthorization({agentId:'recovered',credential:'acb_'+'b'.repeat(64)}),/CODEX_WORKSPACE_NOT_SELECTED/);assert.deepEqual(readFileSync(join(profileDirectory,'credential.dpapi')),before);
});
