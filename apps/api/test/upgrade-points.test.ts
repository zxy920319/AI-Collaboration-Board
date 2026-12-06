import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,symlink,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {withUpgradeLease,upgradeLeaseName} from '../src/local/upgrade-lease.ts';
import {withUpgradePointManager} from '../src/local/upgrade-points.ts';
import {prepareStartupUpgrade} from '../src/local/upgrade.ts';
import {upgradePointFixture,pointKey} from './upgrade-point-fixture.ts';

test('native point catalogue is bounded and source-labelled without reading a secret or changing original work',async t=>{
 const f=await upgradePointFixture(t),point=await f.point(),before=await readFile(f.file),sealed=await readFile(point.file);let keyReads=0;
 await withUpgradePointManager(f.root,{backupKey:()=>{keyReads++;return pointKey;}},async manager=>{
  const result=await manager.list();assert.equal(result.total,1);assert.equal(result.has_more,false);const row=result.points[0]!;
  assert.equal(row.id,point.id);assert.equal(row.location,'active');assert.equal(row.from_version,26);assert.equal(row.to_version,27);assert.match(row.etag,/^"upgrade-point-/);
  assert.equal(JSON.stringify(result).includes(f.root),false);assert.equal(JSON.stringify(result).includes(pointKey),false);
  await assert.rejects(manager.list({limit:101}),/INVALID_UPGRADE_POINT_OPERATION/);
 });
 assert.equal(keyReads,0);assert.deepEqual(await readFile(f.file),before);assert.deepEqual(await readFile(point.file),sealed);
});

test('callback-scoped point manager fences concurrent management and startup, releases after failure and rejects retained methods',async t=>{
 const f=await upgradePointFixture(t);await f.point();let retained:any;
 await assert.rejects(withUpgradePointManager(f.root,{backupKey:()=>pointKey},async manager=>{
  retained=manager;
  const business=new DatabaseSync(f.file);try{business.exec('PRAGMA busy_timeout=0; BEGIN IMMEDIATE; ROLLBACK');}finally{business.close();}
  await assert.rejects(withUpgradePointManager(f.root,{backupKey:()=>pointKey},async()=>{}),/UPGRADE_RECOVERY_BUSY/);
  await assert.rejects(prepareStartupUpgrade(f.root,f.options),/UPGRADE_RECOVERY_BUSY/);throw Error('OWNED_MENU_FAILURE');
 }),/OWNED_MENU_FAILURE/);
 await assert.rejects(retained.list(),/UPGRADE_RECOVERY_SESSION_ENDED/);
 await withUpgradeLease(f.root,async()=>{});assert.equal((await prepareStartupUpgrade(f.root,f.options)).status,'upgraded');
});

test('abrupt owner process exit releases the lease while malformed and reparse lock files remain untouched',async t=>{
 const f=await upgradePointFixture(t),file=join(f.root,upgradeLeaseName),module=pathToFileURL(join(import.meta.dirname,'../src/local/upgrade-lease.ts')).href;
 const code=`import {withUpgradeLease} from ${JSON.stringify(module)};await withUpgradeLease(${JSON.stringify(f.root)},async()=>{console.log('OWNED_LEASE_READY');process.stdin.resume();await new Promise(r=>process.stdin.once('end',r));});`;
 const child=spawn(process.execPath,['--experimental-strip-types','--input-type=module','-e',code],{stdio:['pipe','pipe','pipe'],windowsHide:true});
 try{const [ready]=await once(child.stdout,'data');assert.equal(String(ready).trim(),'OWNED_LEASE_READY');await assert.rejects(withUpgradeLease(f.root,async()=>{}),/UPGRADE_RECOVERY_BUSY/);}finally{const exited=once(child,'exit');child.kill();await exited;}
 await withUpgradeLease(f.root,async()=>{});
 await writeFile(file,'not an owned lease');await assert.rejects(withUpgradeLease(f.root,async()=>{}),/UPGRADE_RECOVERY_LOCK_INVALID/);assert.equal(await readFile(file,'utf8'),'not an owned lease');
 const {unlink}=await import('node:fs/promises');await unlink(file);const target=join(f.root,'owned-link-target');await mkdir(target);await writeFile(join(target,'keep.txt'),'keep');await symlink(target,file,process.platform==='win32'?'junction':'dir');
 await assert.rejects(withUpgradeLease(f.root,async()=>{}),/UPGRADE_RECOVERY_LOCK_INVALID/);assert.equal(await readFile(join(target,'keep.txt'),'utf8'),'keep');
});

test('forged or unknown catalogue material is preserved and never offered as a verified point',async t=>{
 const f=await upgradePointFixture(t),p=await f.point(),original=await readFile(p.report,'utf8');
 await writeFile(join(f.root,'upgrade-points','unknown.txt'),'unrelated');
 for(const fault of ['path','owner-type']){
  const changed=JSON.parse(original);if(fault==='path')changed.file='../../outside';else changed.source_owner_id=[changed.source_owner_id];
  const raw=JSON.stringify(changed);await writeFile(p.report,raw);
  await withUpgradePointManager(f.root,{backupKey:()=>pointKey},async manager=>{const list=await manager.list();assert.equal(list.points.length,0,fault);assert.ok(list.warnings.length);});
  assert.equal(await readFile(p.report,'utf8'),raw);
 }
 assert.equal(await readFile(join(f.root,'upgrade-points','unknown.txt'),'utf8'),'unrelated');
});
