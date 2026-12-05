import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,readdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {secureDataDirectory} from '../src/local/secrets.ts';
import {createBackupStage,cleanupInterruptedBackups} from '../src/local/backup-staging.ts';
test('confirmed dead owned child stages, upgrade partial and unfinished target are reclaimed while live and unmarked content survives',async t=>{
 const root=await mkdtemp(join(tmpdir(),'acb-owned-interrupted-backup-'));secureDataDirectory(root);t.after(async()=>{assert.equal(dirname(resolve(root)),resolve(tmpdir()));await rm(root,{recursive:true,force:true});});const module=new URL('../src/local/backup-staging.ts',import.meta.url).href,secrets=new URL('../src/local/secrets.ts',import.meta.url).href,point=randomUUID(),folder='recovered-'+randomUUID();
 const script=`import {createBackupStage,markRestoreTarget} from ${JSON.stringify(module)};import {secureDataDirectory} from ${JSON.stringify(secrets)};import {mkdir,writeFile} from 'node:fs/promises';import {join} from 'node:path';const root=${JSON.stringify(root)},id=${JSON.stringify(point)};const a=await createBackupStage(root,'upgrade',{pointId:id});await writeFile(join(a,'before.sqlite'),'Owned abandoned plaintext');const b=await createBackupStage(root,'restore');await writeFile(join(b,'payload.bin'),'Owned decrypted original draft');const area=join(root,'upgrade-points');await mkdir(area);secureDataDirectory(area);await writeFile(join(area,'.upgrade-'+id+'.acb.partial-00000000-0000-4000-8000-000000000001'),'Owned incomplete ciphertext');const target=join(root,${JSON.stringify(folder)});await mkdir(target);await markRestoreTarget(b,target);await writeFile(join(target,'board.sqlite'),'Owned incomplete database');process.exit(41);`;
 const child=spawn(process.execPath,['--experimental-strip-types','--input-type=module','-e',script],{stdio:['ignore','pipe','pipe'],windowsHide:true});let errors='';child.stderr.on('data',v=>errors+=v);const code=await new Promise<number|null>((done,fail)=>{child.once('exit',done);child.once('error',fail);});assert.equal(code,41,errors);
 const live=await createBackupStage(root,'backup'),foreign=join(root,'backup-stage-foreign');await mkdir(foreign);await writeFile(join(foreign,'payload.bin'),'Unmarked content must survive');const result=await cleanupInterruptedBackups(root);assert.equal(result.removed_stages,2);assert.equal(result.removed_targets,1);assert.ok((await readdir(root)).includes(live.split(/[\\/]/).at(-1)!));assert.equal(await readFile(join(foreign,'payload.bin'),'utf8'),'Unmarked content must survive');assert.deepEqual((await readdir(join(root,'upgrade-points'))).sort(),['.acb-data']);assert.ok(!(await readdir(root)).includes(folder));
});
