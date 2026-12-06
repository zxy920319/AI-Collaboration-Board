import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {migrate,migrations,openStore} from '../src/local/store.ts';
import {registerMutationFunctions} from '../src/local/mutation-audit.ts';
import {secureDataDirectory} from '../src/local/secrets.ts';
import {validateSnapshotFile} from '../src/local/backup-validate.ts';
import {validateBackupDrafts} from '../src/local/backup-format.ts';
import {sealBackupFile} from '../src/local/backup-crypto.ts';
import {restorePhysicalBackup} from '../src/local/backup-restore.ts';

async function historical(t:any,version:number){
 const root=await mkdtemp(join(tmpdir(),'acb-owned-historical-'));secureDataDirectory(root);
 t.after(async()=>{assert.equal(dirname(resolve(root)),resolve(tmpdir()));assert.match(root,/acb-owned-historical-/);await rm(root,{recursive:true,force:true});});
 const database=join(root,'source.sqlite'),owner=randomUUID(),workspace=randomUUID(),project=randomUUID(),db=new DatabaseSync(database);
 registerMutationFunctions(db);migrate(db,migrations.slice(0,version));
 db.prepare('INSERT INTO local_identity(singleton,owner_id,workspace_id) VALUES(1,?,?)').run(owner,workspace);
 db.prepare('INSERT INTO owner_sessions(token_hash,created_at,last_seen_at) VALUES(?,?,?)').run('owned-historical-cookie',1,1);
 db.prepare('INSERT INTO projects(id,workspace_id,key,name,description,default_ticket_type,background,created_at) VALUES(?,?,?,?,?,?,?,?)').run(project,workspace,'ORIGINAL','Historical project','Original\r\ntext','general',JSON.stringify({kind:'solid',asset_id:null,color:'#f5f2eb',shade_percent:0,photographer:null,source_url:null}),'2026-12-01T00:00:00.000Z');db.close();
 const descriptor=await validateSnapshotFile(database,{schemaVersion:version}),bytes=await readFile(database),drafts=Buffer.from(JSON.stringify({owner,drafts:{}})),password='owned historical archive password';
 async function archive(name:string,change:(manifest:any)=>void=()=>{},sourceBytes=bytes){
  // Frozen v1 framing, independent of the current writer's table inventory.
  const manifest={format_version:1,backup_id:randomUUID(),created_at:'2026-12-01T00:00:00.000Z',database:structuredClone(descriptor),drafts:validateBackupDrafts(drafts),policy:{runtime:'inactive_on_restore',external_secrets:'excluded',provider_profiles:'excluded',capture:'separate_database_and_draft_snapshots'}};
  manifest.database.byte_length=sourceBytes.length;manifest.database.sha256=createHash('sha256').update(sourceBytes).digest('hex');
  change(manifest);const encoded=Buffer.from(JSON.stringify(manifest)),prefix=Buffer.alloc(12);prefix.write('ACBPAY01');prefix.writeUInt32BE(encoded.length,8);
  const payload=join(root,name+'.payload'),sealed=join(root,name+'.acb');await writeFile(payload,Buffer.concat([prefix,encoded,sourceBytes,drafts]));await sealBackupFile(payload,sealed,password);return sealed;
 }
 return {root,database,owner,workspace,project,descriptor,bytes,password,archive};
}

for(const version of [1,26])test('supported historical schema '+version+' restores through isolated migration with source bytes unchanged',async t=>{
 const f=await historical(t,version),source=await f.archive('original'),archiveBytes=await readFile(source),target=join(f.root,'recovered');
 const report=await restorePhysicalBackup(source,f.root,target,f.password);
 assert.equal(report.source_database.schema_version,version);assert.equal(report.restored_database.schema_version,migrations.at(-1)!.version);
 const store=openStore(join(target,'board.sqlite'));try{
  assert.deepEqual(store.identity,{owner_id:f.owner,workspace_id:f.workspace});const row=store.db.prepare('SELECT name,description FROM projects WHERE id=?').get(f.project)!;
  assert.equal(row.name,'Historical project');assert.equal(row.description,'Original\r\ntext');
  assert.equal(store.db.prepare('SELECT count(*) n FROM owner_sessions WHERE revoked=0').get()!.n,0);
 }finally{store.close();}
 assert.deepEqual(await readFile(source),archiveBytes);assert.deepEqual(await readFile(f.database),f.bytes);
 assert.equal((await readdir(f.root)).some(name=>name.startsWith('restore-stage-')),false);
});

test('historical archive metadata cannot hide a version count hash or unknown-table mismatch',async t=>{
 const f=await historical(t,26);
 for(const fault of ['version','count','hash','table','missing-count','current-inventory']){
  const source=await f.archive(fault,m=>{if(fault==='version')m.database.schema_version=999;if(fault==='count')m.database.table_counts.projects++;if(fault==='hash')m.database.sha256='0'.repeat(64);if(fault==='table')m.database.table_counts.unknown_table=0;if(fault==='missing-count')delete m.database.table_counts.projects;if(fault==='current-inventory')m.database.schema_version=migrations.at(-1)!.version;});
  const target=join(f.root,'recovered-'+fault);await assert.rejects(restorePhysicalBackup(source,f.root,target,f.password));
  assert.equal((await readdir(f.root)).includes('recovered-'+fault),false);assert.deepEqual(await readFile(f.database),f.bytes);
 }
});

test('historical encrypted archives still require exact frozen schema and migration checksums',async t=>{
 const f=await historical(t,26);
 for(const fault of ['schema','migration','hidden-future']){
  const copy=join(f.root,fault+'.sqlite');await writeFile(copy,f.bytes);const db=new DatabaseSync(copy);registerMutationFunctions(db);
  try{if(fault==='schema')db.exec('CREATE TRIGGER owned_extra AFTER INSERT ON owner_sessions BEGIN SELECT 1; END');if(fault==='migration')db.exec("UPDATE schema_migrations SET checksum='invalid' WHERE version=1");if(fault==='hidden-future')db.exec('PRAGMA user_version=999');}finally{db.close();}
  const source=await f.archive(fault,()=>{},await readFile(copy)),target=join(f.root,'recovered-'+fault);
  await assert.rejects(restorePhysicalBackup(source,f.root,target,f.password),fault==='hidden-future'?/BACKUP_SCHEMA_UNSUPPORTED/:/BACKUP_SCHEMA_MISMATCH/);
  assert.equal((await readdir(f.root)).includes('recovered-'+fault),false);assert.deepEqual(await readFile(f.database),f.bytes);
 }
});
