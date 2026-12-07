import {lstat,realpath,readFile,open,unlink,link} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

export const upgradeLeaseName='.acb-upgrade-lock';
const same=(a:string,b:string)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const schema='CREATE TABLE lease (singleton INTEGER PRIMARY KEY CHECK(singleton=1),nonce TEXT NOT NULL,pid INTEGER NOT NULL) STRICT';
const appId=0x4143424c;
async function assertNoCompanions(file:string){
 for(const suffix of ['-journal','-wal','-shm'])try{await lstat(file+suffix);throw Error('UPGRADE_RECOVERY_LOCK_INVALID');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
}
export async function assertUpgradeRoot(directory:string){
 const root=resolve(directory),info=await lstat(root),marker=join(root,'.acb-data');
 if(!info.isDirectory()||info.isSymbolicLink()||!same(await realpath(root),root))throw Error('UPGRADE_RECOVERY_AREA_INVALID');
 const m=await lstat(marker);if(!m.isFile()||m.isSymbolicLink()||m.size>100||await readFile(marker,'utf8')!=='AI-Collaboration-Board local data\n')throw Error('UPGRADE_RECOVERY_AREA_INVALID');
 return root;
}
async function initialize(root:string,file:string){
 try{await lstat(file);return;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const temporary=join(root,'.acb-upgrade-lock-init-'+randomUUID()),fd=await open(temporary,'wx',0o600);await fd.close();
 try{
  const db=new DatabaseSync(temporary);try{db.exec(schema+'; PRAGMA application_id='+appId+'; PRAGMA user_version=1');}finally{db.close();}
  const durable=await open(temporary,'r+');try{await durable.sync();}finally{await durable.close();}
  try{await link(temporary,file);}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
 }finally{await unlink(temporary);}
}
/** Dedicated lock DB provides crash-released kernel locking; board.sqlite stays unlocked. */
export async function withUpgradeLease<T>(directory:string,run:(assertHeld:()=>Promise<void>)=>Promise<T>):Promise<T>{
 const root=await assertUpgradeRoot(directory),file=join(root,upgradeLeaseName);await assertNoCompanions(file);await initialize(root,file);
 const original=await lstat(file,{bigint:true});if(!original.isFile()||original.isSymbolicLink()||original.size>65536n)throw Error('UPGRADE_RECOVERY_LOCK_INVALID');
 await assertNoCompanions(file);
 const db=new DatabaseSync(file,{allowExtension:false}),nonce=randomUUID();let active=true,failed=false,entered=false;
 try{
  // The nonce is never committed. An in-memory rollback journal leaves no companion
  // to recover after abrupt exit, while the kernel still releases the exclusive lock.
  if(db.prepare('PRAGMA journal_mode').get()!.journal_mode!=='delete')throw Error('UPGRADE_RECOVERY_LOCK_INVALID');
  db.exec('PRAGMA journal_mode=MEMORY; PRAGMA busy_timeout=0; BEGIN EXCLUSIVE');
  const entries=db.prepare("SELECT type,name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*'").all();
  if(db.prepare('PRAGMA application_id').get()!.application_id!==appId||db.prepare('PRAGMA user_version').get()!.user_version!==1||entries.length!==1||entries[0]!.type!=='table'||entries[0]!.name!=='lease'||entries[0]!.sql!==schema||db.prepare('SELECT count(*) n FROM lease').get()!.n!==0)throw Error('UPGRADE_RECOVERY_LOCK_INVALID');
  db.prepare('INSERT INTO lease VALUES (1,?,?)').run(nonce,process.pid);
  async function assertHeld(){
   if(!active)throw Error('UPGRADE_RECOVERY_SESSION_ENDED');await assertUpgradeRoot(root);const current=await lstat(file,{bigint:true});
   if(current.isSymbolicLink()||current.ino!==original.ino||current.dev!==original.dev||!db.isTransaction)throw Error('UPGRADE_RECOVERY_LOCK_CHANGED');
   const row=db.prepare('SELECT nonce,pid FROM lease WHERE singleton=1').get();if(row?.nonce!==nonce||row?.pid!==process.pid)throw Error('UPGRADE_RECOVERY_LOCK_CHANGED');
  }
  await assertHeld();entered=true;return await run(assertHeld);
 }catch(error){
  failed=true;if(entered||error instanceof Error&&/^UPGRADE_/.test(error.message))throw error;
  if(error instanceof Error&&/locked|busy/i.test(error.message))throw Error('UPGRADE_RECOVERY_BUSY');
  throw Error('UPGRADE_RECOVERY_LOCK_INVALID');
 }finally{
  active=false;try{if(db.isTransaction)db.exec('ROLLBACK');}catch(error){if(!failed)throw error;}finally{db.close();}
 }
}
