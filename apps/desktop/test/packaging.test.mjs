import {acquireNativeFileLease} from '../../api/dist/local/codex/lease.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,writeFile,readFile,mkdir,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

test('package manager verifies staged files, preserves previous version on failure and leaves data outside uninstall', {skip:process.platform!=='win32'},async t=>{
 const scratch=await mkdtemp(join(tmpdir(),'acb-package-fixture-'));
 t.after(()=>rm(scratch,{recursive:true,force:true}));
 const source=join(scratch,'source'),root=join(scratch,'installed'),data=join(scratch,'data');
 await mkdir(source);await mkdir(data);await writeFile(join(data,'keep.txt'),'user data');await writeFile(join(data,'.acb-data'),'AI-Collaboration-Board local data\n');
 for(const name of ['Manage.ps1','Launch.cmd','Rollback.cmd','Uninstall.cmd','Uninstall-And-Delete-Data.cmd','CLI.ps1','Startup.ps1'])await cp(new URL('../packaging/'+name,import.meta.url),join(source,name));
 const deep='node_modules/'+('nested-package-name/'.repeat(10))+'fixture.txt';
 await mkdir(join(source,deep,'..'),{recursive:true});await writeFile(join(source,deep),'deep fixture');
 await writeFile(join(source,'payload.txt'),'first');
 async function manifest(version){
  const files=[];
  for(const path of ['Manage.ps1','Launch.cmd','Rollback.cmd','Uninstall.cmd','Uninstall-And-Delete-Data.cmd','CLI.ps1','Startup.ps1','payload.txt',deep])files.push({path,sha256:createHash('sha256').update(await readFile(join(source,path))).digest('hex')});
  await writeFile(join(source,'package-manifest.json'),JSON.stringify({platform:'win32',arch:'x64',version,files}));
 }
 const powershell=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
 const run=action=>execFileSync(powershell,['-NoProfile','-ExecutionPolicy','Bypass','-File',join(source,'Manage.ps1'),'-Action',action,'-Root',root,'-NoLaunch','-NoStartup','-DataDirectory',data],{encoding:'utf8',windowsHide:true,stdio:'pipe'});
 await manifest('0.1.0-first');
 const interrupted=join(scratch,'interrupted');await mkdir(interrupted);await writeFile(join(interrupted,'.acb-package'),'AI-Collaboration-Board managed package v1');await mkdir(join(interrupted,'current.json'));
 const resume=()=>execFileSync(powershell,['-NoProfile','-ExecutionPolicy','Bypass','-File',join(source,'Manage.ps1'),'-Action','install','-Root',interrupted,'-DataDirectory',data,'-NoLaunch','-NoStartup'],{windowsHide:true,stdio:'pipe'});
 assert.throws(resume);await rm(join(interrupted,'current.json'),{recursive:true});assert.doesNotThrow(resume);
 assert.ok(await readFile(join(interrupted,'current.json'),'utf8'));
 run('install');
 const first=await readFile(join(root,'current.json'),'utf8');
 await manifest('0.1.0-second');await writeFile(join(source,'payload.txt'),'tampered');
 assert.throws(()=>run('install'));
 assert.equal(await readFile(join(root,'current.json'),'utf8'),first);
 assert.equal((await readdir(join(root,'versions'))).filter(name=>name.startsWith('.staging')).length,0);
 await manifest('0.1.0-second');run('install');
 const second=await readFile(join(root,'current.json'),'utf8');assert.notEqual(first,second);
 assert.equal((await readdir(join(root,'versions'))).length,2);
 run('rollback');assert.equal(await readFile(join(root,'current.json'),'utf8'),first);
 run('rollback');assert.equal(await readFile(join(root,'current.json'),'utf8'),second);
 assert.throws(()=>execFileSync(powershell,['-NoProfile','-Command',`$lock=[IO.File]::Open('${join(root,'.package-lock').replaceAll("'","''")}',[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None);try { & '${join(source,'Manage.ps1').replaceAll("'","''")}' -Action uninstall -Root '${root.replaceAll("'","''")}'; exit 0 } catch { exit 7 } finally {$lock.Dispose()}`],{windowsHide:true,stdio:'pipe'}));
 assert.equal(await readFile(join(root,'current.json'),'utf8'),second);
 run('uninstall');assert.equal(await readFile(join(data,'keep.txt'),'utf8'),'user data');
 assert.deepEqual((await readdir(root)).sort(),['.acb-package','.package-lock','installation.json']);
 assert.equal(JSON.parse(await readFile(join(root,'installation.json'),'utf8')).data_directory,data);
 execFileSync(powershell,['-NoProfile','-ExecutionPolicy','Bypass','-File',join(source,'Manage.ps1'),'-Action','install','-Root',root,'-NoLaunch','-NoStartup'],{windowsHide:true,stdio:'pipe'});
 assert.ok(await readFile(join(root,'current.json'),'utf8'));
 assert.equal(JSON.parse(await readFile(join(root,'installation.json'),'utf8')).data_directory,data);
 await rm(join(data,'.acb-data'));
 assert.throws(()=>execFileSync(powershell,['-NoProfile','-ExecutionPolicy','Bypass','-File',join(source,'Manage.ps1'),'-Action','uninstall','-Root',root,'-DeleteData','-ConfirmDeleteData'],{windowsHide:true,stdio:'pipe'}));
 assert.equal(await readFile(join(data,'keep.txt'),'utf8'),'user data');
 await writeFile(join(data,'.acb-data'),'AI-Collaboration-Board local data\n');
 const active=await acquireNativeFileLease(data,'.acb-runtime-lock','BUSY');
 try{
  assert.throws(()=>execFileSync(powershell,['-NoProfile','-ExecutionPolicy','Bypass','-File',join(source,'Manage.ps1'),'-Action','uninstall','-Root',root,'-DeleteData','-ConfirmDeleteData'],{windowsHide:true,stdio:'pipe'}));
  assert.ok(await readFile(join(root,'current.json'),'utf8'));
  assert.equal(await readFile(join(data,'keep.txt'),'utf8'),'user data');
 }finally{await active.close();}

 execFileSync(powershell,['-NoProfile','-ExecutionPolicy','Bypass','-File',join(source,'Manage.ps1'),'-Action','uninstall','-Root',root,'-DeleteData','-ConfirmDeleteData'],{windowsHide:true,stdio:'pipe'});
 await assert.rejects(readFile(join(data,'keep.txt')),error=>error.code==='ENOENT');
});
