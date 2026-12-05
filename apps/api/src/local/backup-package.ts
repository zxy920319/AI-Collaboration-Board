import {lstat,realpath,readFile,mkdtemp,rm} from 'node:fs/promises';
import {resolve,join,dirname,basename} from 'node:path';
import type {Store} from './store.ts';
import {secureDataDirectory} from './secrets.ts';
import {captureSqlite} from './backup-capture.ts';
import {validateSnapshotFile} from './backup-validate.ts';
import {writeBackupPayload} from './backup-format.ts';
import {sealBackupFile,assertBackupPassphrase} from './backup-crypto.ts';
type Options={readDrafts:()=>Promise<Buffer>;assertAllowed?:()=>void|Promise<void>};
const samePath=(a:string,b:string)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
/** Internal owner-authorized orchestration. Native UI supplies only a chosen encrypted output location. */
export async function createPhysicalBackup(store:Store,privateRoot:string,destination:string,password:string,options:Options){
 await options.assertAllowed?.();assertBackupPassphrase(password);
 try{await lstat(destination);throw Error('BACKUP_TARGET_EXISTS');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const root=resolve(privateRoot),info=await lstat(root),marker=join(root,'.acb-data'),markerInfo=await lstat(marker);if(!info.isDirectory()||info.isSymbolicLink()||!samePath(await realpath(root),root)||!markerInfo.isFile()||markerInfo.isSymbolicLink()||await readFile(marker,'utf8')!=='AI-Collaboration-Board local data\n')throw Error('BACKUP_PRIVATE_ROOT_REQUIRED');
 const stage=await mkdtemp(join(root,'backup-stage-'));try{
  secureDataDirectory(stage);const database=join(stage,'database.sqlite'),payload=join(stage,'payload.bin');await captureSqlite(store,database);const descriptor=await validateSnapshotFile(database),drafts=await options.readDrafts();if(!Buffer.isBuffer(drafts)||drafts.length>2*1024*1024)throw Error('INVALID_BACKUP_DRAFTS');let owner;try{owner=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(drafts)).owner;}catch{throw Error('INVALID_BACKUP_DRAFTS');}if(owner!==store.identity.owner_id)throw Error('BACKUP_DRAFT_OWNER_MISMATCH');const manifest=await writeBackupPayload(database,descriptor,drafts,payload);await sealBackupFile(payload,destination,password,options.assertAllowed?{beforePublish:options.assertAllowed}:{});return {format_version:1 as const,backup_id:manifest.backup_id,created_at:manifest.created_at,database:descriptor,drafts:manifest.drafts,ciphertext_byte_length:(await lstat(destination)).size};
 }finally{
  const absolute=resolve(stage);if(!samePath(dirname(absolute),root)||!basename(absolute).startsWith('backup-stage-')||(await lstat(absolute)).isSymbolicLink()||!samePath(await realpath(absolute),absolute))throw Error('BACKUP_STAGING_CHANGED');await rm(absolute,{recursive:true,force:true});
 }
}
