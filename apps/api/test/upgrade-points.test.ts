import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,symlink,mkdir,readdir,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import filesystem from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {createHash,randomUUID} from 'node:crypto';
import {withUpgradeLease,upgradeLeaseName} from '../src/local/upgrade-lease.ts';
import {withUpgradePointManager} from '../src/local/upgrade-points.ts';
import {prepareStartupUpgrade} from '../src/local/upgrade.ts';
import {upgradePointFixture,pointKey} from './upgrade-point-fixture.ts';
import {secureDataDirectory} from '../src/local/secrets.ts';
import {openStore,migrations} from '../src/local/store.ts';
import {unsealBackupFile,sealBackupFile} from '../src/local/backup-crypto.ts';

const select=(row:any)=>({id:row.id,location:row.location,etag:row.etag});

test('native point catalogue is bounded and source-labelled without reading a secret or changing original work',async t=>{
 const f=await upgradePointFixture(t),point=await f.point(),before=await readFile(f.file),sealed=await readFile(point.file);let keyReads=0;
 await withUpgradePointManager(f.root,{backupKey:()=>{keyReads++;return pointKey;}},async manager=>{
  const result=await manager.list();assert.equal(result.total,1);assert.equal(result.has_more,false);const row=result.points[0]!;
  assert.equal(row.id,point.id);assert.equal(row.location,'active');assert.equal(row.from_version,26);assert.equal(row.to_version,migrations.at(-1)!.version);assert.match(row.etag,/^"upgrade-point-/);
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
 const closed=once(child,'close');
 let stderr='';
 child.stderr.setEncoding('utf8').on('data',chunk=>{stderr+=chunk;});
 try {
  const [ready]=await Promise.race([
   once(child.stdout,'data',{signal:AbortSignal.timeout(30_000)}),
   closed.then(([status,signal])=>{throw Error(`Lease worker exited before readiness (${status??signal}): ${stderr}`);})
  ]);
  assert.equal(String(ready).trim(),'OWNED_LEASE_READY');
  await assert.rejects(withUpgradeLease(f.root,async()=>{}),/UPGRADE_RECOVERY_BUSY/);
 } finally {
  if(child.exitCode===null && child.signalCode===null)child.kill();
  await closed;
 }
 await withUpgradeLease(f.root,async()=>{});
 await writeFile(file,'not an owned lease');await assert.rejects(withUpgradeLease(f.root,async()=>{}),/UPGRADE_RECOVERY_LOCK_INVALID/);assert.equal(await readFile(file,'utf8'),'not an owned lease');
 const {unlink}=await import('node:fs/promises');await unlink(file);const target=join(f.root,'owned-link-target');await mkdir(target);await writeFile(join(target,'keep.txt'),'keep');await symlink(target,file,process.platform==='win32'?'junction':'dir');
 await assert.rejects(withUpgradeLease(f.root,async()=>{}),/UPGRADE_RECOVERY_LOCK_INVALID/);assert.equal(await readFile(join(target,'keep.txt'),'utf8'),'keep');
});

for(const suffix of ['-journal','-wal','-shm'])test('lease refuses and preserves an unknown SQLite companion '+suffix,async t=>{
 const f=await upgradePointFixture(t);await withUpgradeLease(f.root,async()=>{});
 const file=join(f.root,upgradeLeaseName+suffix),sentinel='Unrelated companion material';await writeFile(file,sentinel);
 let entered=false;await assert.rejects(withUpgradeLease(f.root,async()=>{entered=true;}),/UPGRADE_RECOVERY_LOCK_INVALID/);
 assert.equal(entered,false);assert.equal(await readFile(file,'utf8'),sentinel);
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

test('explicit archive frees one of five active slots while retaining exact backup bytes and a retryable receipt',async t=>{
 const f=await upgradePointFixture(t);for(let i=0;i<5;i++)await f.point();await assert.rejects(prepareStartupUpgrade(f.root,f.options),/UPGRADE_RETENTION_LIMIT/);
 const original=await readFile(f.file);let keyReads=0;
 await withUpgradePointManager(f.root,{backupKey:()=>{keyReads++;return pointKey;}},async manager=>{
  const list=await manager.list();assert.equal(list.points.length,5);const chosen=select(list.points[0]),file=join(f.root,'upgrade-points','upgrade-'+chosen.id+'.acb'),before=await readFile(file);
  const result=await manager.archive(chosen);assert.equal(result.archived,true);assert.equal(result.id,chosen.id);
  assert.deepEqual(await readFile(join(f.root,'archived-upgrade-points','upgrade-'+chosen.id+'.acb')),before);
  assert.equal((await readdir(join(f.root,'upgrade-points'))).filter(n=>n.endsWith('.acb')).length,4);
  const retry=await manager.archive(chosen);assert.equal(retry.already_archived,true);
  const updated=await manager.list();assert.equal(updated.points.filter((p:any)=>p.location==='active').length,4);assert.equal(updated.points.filter((p:any)=>p.location==='archived').length,1);
 });
 assert.equal(keyReads,0);assert.deepEqual(await readFile(f.file),original);assert.equal(await readFile(join(f.root,'drafts.json'),'utf8'),f.drafts);
 assert.equal((await prepareStartupUpgrade(f.root,f.options)).status,'upgraded');
});

test('archive publication interruption keeps active original and resumes from the identical verified copy',async t=>{
 const f=await upgradePointFixture(t),p=await f.point(),before=await readFile(p.file),original=await readFile(f.file);let chosen:any;
 await assert.rejects(withUpgradePointManager(f.root,{backupKey:()=>pointKey,beforeArchiveRelease:()=>{throw Error('OWNED_ARCHIVE_INTERRUPTION');}},async manager=>{
  chosen=select((await manager.list()).points[0]);await manager.archive(chosen);
 }),/OWNED_ARCHIVE_INTERRUPTION/);
 assert.deepEqual(await readFile(p.file),before);assert.deepEqual(await readFile(join(f.root,'archived-upgrade-points','upgrade-'+p.id+'.acb')),before);
 await withUpgradePointManager(f.root,{backupKey:()=>pointKey},async manager=>{assert.equal((await manager.archive(chosen)).archived,true);});
 assert.deepEqual(await readFile(f.file),original);
});

test('stale selection corrupt ciphertext and conflicting archive paths never remove active or competing material',async t=>{
 for(const fault of ['stale','ciphertext','destination']){
  const f=await upgradePointFixture(t),p=await f.point(),original=await readFile(f.file);
  await withUpgradePointManager(f.root,{backupKey:()=>pointKey},async manager=>{
   let chosen=select((await manager.list()).points[0]);
   if(fault==='stale'){const metadata=JSON.parse(await readFile(p.report,'utf8'));metadata.ciphertext_sha256='0'.repeat(64);await writeFile(p.report,JSON.stringify(metadata));}
   if(fault==='ciphertext'){const bytes=await readFile(p.file);bytes[bytes.length-1]=bytes[bytes.length-1]!^1;await writeFile(p.file,bytes);chosen=select((await manager.list()).points[0]);}
   if(fault==='destination'){const area=join(f.root,'archived-upgrade-points');secureDataDirectory(area);await writeFile(join(area,'upgrade-'+p.id+'.acb'),'Competing archive file');}
   const before=await readFile(p.file);await assert.rejects(manager.archive(chosen),/UPGRADE_POINT_(?:CHANGED|CHECKSUM_MISMATCH|ARCHIVE_EXISTS)/);assert.deepEqual(await readFile(p.file),before);
  });
  if(fault==='destination')assert.equal(await readFile(join(f.root,'archived-upgrade-points','upgrade-'+p.id+'.acb'),'utf8'),'Competing archive file');
  assert.deepEqual(await readFile(f.file),original);
 }
});

test('source changed after archive publication is preserved instead of releasing an unrelated active generation',async t=>{
 const f=await upgradePointFixture(t),p=await f.point(),before=await readFile(p.file);let changed='';
 await assert.rejects(withUpgradePointManager(f.root,{backupKey:()=>pointKey,beforeArchiveRelease:async()=>{const m=JSON.parse(await readFile(p.report,'utf8'));m.ciphertext_sha256='1'.repeat(64);changed=JSON.stringify(m);await writeFile(p.report,changed);}},async manager=>{await manager.archive(select((await manager.list()).points[0]));}),/UPGRADE_POINT_CHANGED/);
 assert.deepEqual(await readFile(p.file),before);assert.equal(await readFile(p.report,'utf8'),changed);
 assert.deepEqual(await readFile(join(f.root,'archived-upgrade-points','upgrade-'+p.id+'.acb')),before);
});

for(const part of ['ciphertext','report','receipt'])for(const change of ['removed','replaced'])test('archive preserves active original when published '+part+' is '+change+' before release',async t=>{
 const f=await upgradePointFixture(t),p=await f.point(),before=await readFile(p.file),report=await readFile(p.report),business=await readFile(f.file);
 const name=part==='receipt'?'archive-'+p.id+'.json':'upgrade-'+p.id+(part==='ciphertext'?'.acb':'.json'),destination=join(f.root,'archived-upgrade-points',name),replacement=Buffer.from('Competing archive material');
 await assert.rejects(withUpgradePointManager(f.root,{backupKey:()=>pointKey,beforeArchiveRelease:async()=>{
  if(change==='removed')await unlink(destination);else await writeFile(destination,replacement);
 }},async manager=>{await manager.archive(select((await manager.list()).points[0]));}));
 assert.deepEqual(await readFile(p.file),before);assert.deepEqual(await readFile(p.report),report);assert.deepEqual(await readFile(f.file),business);
 assert.equal(await readFile(join(f.root,'drafts.json'),'utf8'),f.drafts);
 if(change==='replaced')assert.deepEqual(await readFile(destination),replacement);else await assert.rejects(readFile(destination),{code:'ENOENT'});
});

for(const missing of ['none','report','receipt'])test('archive retry reuses verified published members under low space with missing '+missing,async t=>{
 const f=await upgradePointFixture(t),p=await f.point(),before=await readFile(p.file);let chosen:any;
 await assert.rejects(withUpgradePointManager(f.root,{backupKey:()=>pointKey,beforeArchiveRelease:()=>{throw Error('OWNED_INTERRUPTION');}},async manager=>{chosen=select((await manager.list()).points[0]);await manager.archive(chosen);}),/OWNED_INTERRUPTION/);
 if(missing!=='none')await unlink(join(f.root,'archived-upgrade-points',(missing==='receipt'?'archive-':'upgrade-')+p.id+'.json'));
 const previous=filesystem.statfs;filesystem.statfs=(async()=>({bavail:missing==='none'?0n:16n*1024n*1024n+65536n,bsize:1n})) as any;syncBuiltinESMExports();
 try{await withUpgradePointManager(f.root,{backupKey:()=>pointKey},async manager=>{assert.equal((await manager.archive(chosen)).archived,true);});}finally{filesystem.statfs=previous;syncBuiltinESMExports();}
 assert.deepEqual(await readFile(join(f.root,'archived-upgrade-points','upgrade-'+p.id+'.acb')),before);
 await assert.rejects(readFile(p.file),{code:'ENOENT'});assert.equal((await readdir(f.root)).some(n=>n.startsWith('upgrade-stage-')),false);
});

for(const version of [1,26])test('private schema '+version+' point recovers only into a new inactive copy with original draft and source untouched',async t=>{
 const f=await upgradePointFixture(t,version),p=await f.point(),business=await readFile(f.file);let keyReads=0;
 await writeFile(join(f.root,'owned-secret-sentinel'),'Original private secret material');
 await withUpgradePointManager(f.root,{backupKey:()=>{keyReads++;return pointKey;}},async manager=>{
  let chosen=select((await manager.list()).points[0]);if(version===26){await manager.archive(chosen);chosen=select((await manager.list()).points.find((r:any)=>r.location==='archived'));}
  const source=join(f.root,chosen.location==='active'?'upgrade-points':'archived-upgrade-points','upgrade-'+p.id+'.acb'),before=await readFile(source);
  const recovered=await manager.restore(chosen);assert.match(recovered.folder,/^recovered-[a-f0-9-]{36}$/);assert.equal(recovered.report.backup_id,p.id);assert.equal(recovered.report.source_database.schema_version,version);assert.equal(recovered.report.restored_database.schema_version,migrations.at(-1)!.version);assert.equal(recovered.draft_policy,'database_only_original_drafts_unchanged');
  const directory=join(f.root,recovered.folder),store=openStore(join(directory,'board.sqlite'));try{assert.deepEqual(store.identity,{owner_id:f.owner,workspace_id:f.workspace});assert.equal(store.db.prepare('SELECT description FROM projects WHERE id=?').get(f.project)!.description,'Original\r\nsource');assert.equal(store.db.prepare('SELECT count(*) n FROM owner_sessions').get()!.n,0);assert.equal(store.db.prepare('SELECT count(*) n FROM agent_tokens').get()!.n,0);}finally{store.close();}
  assert.deepEqual(JSON.parse(await readFile(join(directory,'recovered-drafts.json'),'utf8')),{owner:f.owner,drafts:{}});assert.deepEqual(await readFile(source),before);
 });
 assert.equal(keyReads,1);assert.deepEqual(await readFile(f.file),business);assert.equal(await readFile(join(f.root,'drafts.json'),'utf8'),f.drafts);assert.equal(await readFile(join(f.root,'owned-secret-sentinel'),'utf8'),'Original private secret material');
 assert.equal((await readdir(f.root)).some(n=>n.startsWith('restore-stage-')),false);
});

test('private recovery refuses missing wrong or forged original material without changing the current workspace',async t=>{
 for(const fault of ['missing-key','wrong-key','identity','ciphertext','schema','hidden-future']){
  const f=await upgradePointFixture(t),p=await f.point(),business=await readFile(f.file);let m=JSON.parse(await readFile(p.report,'utf8'));
  if(fault==='identity'){m.source_workspace_id=randomUUID();await writeFile(p.report,JSON.stringify(m));}
  if(fault==='ciphertext'){const bytes=await readFile(p.file);bytes[bytes.length-1]=bytes[bytes.length-1]!^1;await writeFile(p.file,bytes);m.ciphertext_sha256=createHash('sha256').update(bytes).digest('hex');await writeFile(p.report,JSON.stringify(m));}
  if(['schema','hidden-future'].includes(fault)){
   const raw=join(f.root,'owned-mutated.sqlite'),sealed=join(f.root,'owned-mutated.acb');await unsealBackupFile(p.file,raw,pointKey);const db=new DatabaseSync(raw);try{db.exec(fault==='schema'?'CREATE TABLE owned_extra(value TEXT) STRICT':'PRAGMA user_version=999');}finally{db.close();}
   const bytes=await readFile(raw);m.database.byte_length=bytes.length;m.database.sha256=createHash('sha256').update(bytes).digest('hex');await sealBackupFile(raw,sealed,pointKey);const encrypted=await readFile(sealed);await writeFile(p.file,encrypted);m.ciphertext_byte_length=encrypted.length;m.ciphertext_sha256=createHash('sha256').update(encrypted).digest('hex');await writeFile(p.report,JSON.stringify(m));
  }
  const before=await readFile(p.file);
  await withUpgradePointManager(f.root,{backupKey:()=>{if(fault==='missing-key')throw Error('UPGRADE_POINT_KEY_MISSING');return fault==='wrong-key'?'wrong original private point key':pointKey;}},async manager=>{const chosen=select((await manager.list()).points[0]);await assert.rejects(manager.restore(chosen));});
  assert.deepEqual(await readFile(f.file),business);assert.deepEqual(await readFile(p.file),before);assert.equal((await readdir(f.root)).some(n=>n.startsWith('recovered-')),false);assert.equal(await readFile(join(f.root,'drafts.json'),'utf8'),f.drafts);
 }
});

test('occupied recovery target and changed selection refuse before original key lookup',async t=>{
 const f=await upgradePointFixture(t),p=await f.point(),id=randomUUID(),target=join(f.root,'recovered-'+id);await mkdir(target);await writeFile(join(target,'keep.txt'),'Competing recovery');let keys=0;
 await withUpgradePointManager(f.root,{backupKey:()=>{keys++;return pointKey;},recoveryId:()=>id},async manager=>{
  const chosen=select((await manager.list()).points[0]);await assert.rejects(manager.restore(chosen),/BACKUP_TARGET_EXISTS/);
  const m=JSON.parse(await readFile(p.report,'utf8'));m.ciphertext_sha256='0'.repeat(64);await writeFile(p.report,JSON.stringify(m));await assert.rejects(manager.restore(chosen),/UPGRADE_POINT_CHANGED/);
 });
 assert.equal(keys,0);assert.equal(await readFile(join(target,'keep.txt'),'utf8'),'Competing recovery');
});
