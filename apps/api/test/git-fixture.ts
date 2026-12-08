import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import type {TestContext} from 'node:test';
export function gitFixture(t:TestContext){
 const cwd=mkdtempSync(join(tmpdir(),'witchup-git-'));
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const git=(...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']}).trim();
 git('init','-b','main');git('config','user.name','Witchup Test');git('config','user.email','test@example.invalid');writeFileSync(join(cwd,'work.txt'),'base');git('add','.');git('commit','-m','base');const baseCommit=git('rev-parse','HEAD');git('checkout','-b','task/work');writeFileSync(join(cwd,'work.txt'),'result');git('commit','-am','result');const resultCommit=git('rev-parse','HEAD');
 return {cwd,url:pathToFileURL(cwd).href,git,baseCommit,resultCommit};
}
