import {withUpgradeLease,upgradeLeaseName} from './upgrade-lease.ts';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID,createHash} from 'node:crypto';
import {lstat,realpath,readFile,mkdir,mkdtemp,rm,readdir,writeFile,unlink,open} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,join,dirname,basename} from 'node:path';
import {migrations,migrateInTransaction,type Store} from './store.ts';
import {registerMutationFunctions} from './mutation-audit.ts';
import {secureDataDirectory} from './secrets.ts';
import {captureSqlite} from './backup-capture.ts';
import {createBackupStage} from './backup-staging.ts';
import {validateSnapshotFile,validateSnapshotSchema} from './backup-validate.ts';
import {sealBackupFile} from './backup-crypto.ts';

type Options={assertOriginalSecrets:(needsTokenPepper:boolean)=>void;backupKey:()=>string|Promise<string>;beforeMigrate?:(db:DatabaseSync)=>void;availableBytes?:()=>Promise<bigint>};
type Point={file:string;source_owner_id:string;source_workspace_id:string;from_version:number;to_version:number;database:Awaited<ReturnType<typeof validateSnapshotFile>>;ciphertext_sha256:string;ciphertext_byte_length:number};
const markerText='AI-Collaboration-Board local data\n',same=(a:string,b:string)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
async function digest(file:string){const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);return hash.digest('hex');}
async function verifyRoot(root:string){const info=await lstat(root),marker=join(root,'.acb-data'),m=await lstat(marker);if(!info.isDirectory()||info.isSymbolicLink()||!same(await realpath(root),root)||!m.isFile()||m.isSymbolicLink()||await readFile(marker,'utf8')!==markerText)throw Error('UPGRADE_RECOVERY_AREA_INVALID');}
async function area(root:string){const folder=join(root,'upgrade-points');try{await mkdir(folder,{mode:0o700});secureDataDirectory(folder);}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}await verifyRoot(folder);const names=await readdir(folder);if(names.some(n=>n!=='.acb-data'&&!/^upgrade-[a-f0-9-]{36}\.(acb|json)$/.test(n)))throw Error('UPGRADE_RECOVERY_AREA_INVALID');for(const name of names){const info=await lstat(join(folder,name));if(!info.isFile()||info.isSymbolicLink())throw Error('UPGRADE_RECOVERY_AREA_INVALID');}if(names.filter(n=>n.endsWith('.acb')).length>=5)throw Error('UPGRADE_RETENTION_LIMIT');return folder;}
/** Runs before the server opens/migrates its Store. No original secret is generated as a replacement. */
export async function prepareStartupUpgrade(dataDirectory:string,options:Options){
 const root=resolve(dataDirectory);await verifyRoot(root);
 try{await lstat(join(root,upgradeLeaseName));}catch(error){
  if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;
  // Cold invalid source/secret must refuse before creating even advisory metadata.
  const filename=join(root,'board.sqlite');let info;
  try{info=await lstat(filename);}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  if(info){
   if(!info.isFile()||info.isSymbolicLink())throw Error('UNSAFE_DATA_DIRECTORY');
   const check=new DatabaseSync(filename,{readOnly:true,allowExtension:false});registerMutationFunctions(check);
   try{const version=Number(check.prepare('PRAGMA user_version').get()!.user_version);if(version<1||version>migrations.at(-1)!.version)throw Error('UNSUPPORTED_SCHEMA');validateSnapshotSchema(check,version);options.assertOriginalSecrets(version>=7&&Number(check.prepare('SELECT count(*) n FROM agent_tokens').get()!.n)>0);}finally{check.close();}
  }else options.assertOriginalSecrets(false);
 }
 return withUpgradeLease(root,()=>prepareUnderLease(root,options));
}
async function prepareUnderLease(dataDirectory:string,options:Options){
 const root=resolve(dataDirectory);await verifyRoot(root);const filename=join(root,'board.sqlite'),latest=migrations.at(-1)!.version;let file;
 try{file=await lstat(filename);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT'){options.assertOriginalSecrets(false);return {status:'created' as const,from_version:0,to_version:latest,recovery_point:null};}throw error;}
 if(!file.isFile()||file.isSymbolicLink())throw Error('UNSAFE_DATA_DIRECTORY');const guard=new DatabaseSync(filename,{allowExtension:false});registerMutationFunctions(guard);guard.function('acb_fold',{deterministic:true},v=>String(v??'').normalize('NFKC').toLowerCase());guard.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');let stage:string|undefined,reader:DatabaseSync|undefined;
 try{
  guard.exec('BEGIN IMMEDIATE');const version=Number(guard.prepare('PRAGMA user_version').get()!.user_version);if(version>latest||version<1)throw Error('UNSUPPORTED_SCHEMA');
  validateSnapshotSchema(guard,version);const needsToken=version>=7&&Number(guard.prepare('SELECT count(*) n FROM agent_tokens').get()!.n)>0;options.assertOriginalSecrets(needsToken);
  if(version===latest){guard.exec('COMMIT');return {status:'current' as const,from_version:version,to_version:latest,recovery_point:null};}
  const identity=guard.prepare('SELECT owner_id,workspace_id FROM local_identity WHERE singleton=1').get();if(!identity)throw Error('UPGRADE_IDENTITY_REQUIRED');const directory=await area(root),id=randomUUID();stage=await createBackupStage(root,'upgrade',{pointId:id});const raw=join(stage,'before.sqlite');reader=new DatabaseSync(filename,{readOnly:true,allowExtension:false});
  const source:Store={db:reader,identity:{owner_id:String(identity.owner_id),workspace_id:String(identity.workspace_id)},close:()=>{}};await captureSqlite(source,raw,options.availableBytes?{availableBytes:options.availableBytes}:{});reader.close();reader=undefined;const database=await validateSnapshotFile(raw,{schemaVersion:version}),name='upgrade-'+id+'.acb',sealed=join(directory,name);
  // The key stays OS-protected outside the DB; this is a private recovery point, not a portable export.
  await sealBackupFile(raw,sealed,await options.backupKey());const point:Point={file:'upgrade-points/'+name,source_owner_id:String(identity.owner_id),source_workspace_id:String(identity.workspace_id),from_version:version,to_version:latest,database,ciphertext_sha256:await digest(sealed),ciphertext_byte_length:(await lstat(sealed)).size};const report=join(directory,'upgrade-'+id+'.json');try{await writeFile(report,JSON.stringify({kind:'private-pre-upgrade',...point}),{flag:'wx',mode:0o600});const fd=await open(report,'r+');try{await fd.sync();}finally{await fd.close();}}catch(error){await unlink(sealed);throw error;}
  options.beforeMigrate?.(guard);migrateInTransaction(guard,migrations);validateSnapshotSchema(guard);const after=guard.prepare('SELECT owner_id,workspace_id FROM local_identity WHERE singleton=1').get();if(after?.owner_id!==identity.owner_id||after?.workspace_id!==identity.workspace_id)throw Error('UPGRADE_IDENTITY_CHANGED');guard.exec('COMMIT');return {status:'upgraded' as const,from_version:version,to_version:latest,recovery_point:point};
 }catch(error){if(guard.isTransaction)guard.exec('ROLLBACK');throw error;}
 finally{reader?.close();guard.close();if(stage){const absolute=resolve(stage);if(!same(dirname(absolute),root)||!basename(absolute).startsWith('upgrade-stage-')||(await lstat(absolute)).isSymbolicLink()||!same(await realpath(absolute),absolute))throw Error('BACKUP_STAGING_CHANGED');await rm(absolute,{recursive:true,force:true});}}
}
