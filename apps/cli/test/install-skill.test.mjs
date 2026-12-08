import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {installSkill} from '../../../integrations/install-skill.mjs';

test('DSH install is repeatable and preserves a different existing skill',t=>{
  const root=mkdtempSync(join(tmpdir(),'acb-skill-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const path=installSkill('dsh',root),body=readFileSync(path,'utf8');
  assert.equal(path,join(root,'.agents','skills','acb-collaboration','SKILL.md'));
  assert.ok(body.includes('--profile $env:ACB_PROFILE status'));
  assert.ok(!body.includes('{{PROFILE}}'));
  assert.equal(installSkill('dsh',root),path);
  writeFileSync(path,'Existing owner skill');
  assert.throws(()=>installSkill('dsh',root),/EXISTING_SKILL_DIFFERS/);
  assert.equal(readFileSync(path,'utf8'),'Existing owner skill');
});

test('Antigravity gets its own profile in the documented workspace skill directory',t=>{
  assert.throws(()=>installSkill('antigravity'),/WORKSPACE_REQUIRED/);
  const root=mkdtempSync(join(tmpdir(),'acb-agy-skill-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const path=installSkill('antigravity',root),body=readFileSync(path,'utf8');
  assert.equal(path,join(root,'.agents','skills','acb-collaboration','SKILL.md'));
  assert.ok(body.includes('--profile $env:ACB_PROFILE status'));
  assert.ok(body.includes('ACB_PROFILE'));
  assert.equal(installSkill('antigravity',root),path);
});

test('Claude project skill uses an isolated profile and preserves owner content',t=>{
  const root=mkdtempSync(join(tmpdir(),'acb-claude-skill-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  assert.throws(()=>installSkill('claude'),/WORKSPACE_REQUIRED/);
  const file=installSkill('claude',root),body=readFileSync(file,'utf8');
  assert.equal(file,join(root,'.claude','skills','acb-collaboration','SKILL.md'));
  assert.ok(body.includes('--profile $env:ACB_PROFILE status'));
  assert.ok(body.includes('ACB_PROFILE'));
  assert.equal(installSkill('claude',root),file);
  writeFileSync(file,'Owner instructions');
  assert.throws(()=>installSkill('claude',root),/EXISTING_SKILL_DIFFERS/);
  assert.equal(readFileSync(file,'utf8'),'Owner instructions');
});

test('DSH and Antigravity share one skill with explicit per-conversation profiles',t=>{
 const root=mkdtempSync(join(tmpdir(),'acb-shared-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const dsh=installSkill('dsh',root);assert.equal(installSkill('antigravity',root),dsh);
 const body=readFileSync(dsh,'utf8');assert.ok(body.includes('Stop if it is absent'));
 assert.ok(!body.includes('--profile dsh'));assert.ok(!body.includes('--profile antigravity'));
});
