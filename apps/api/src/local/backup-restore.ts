import {createReadStream,createWriteStream,writeFileSync} from 'node:fs';
import {lstat,realpath,readFile,mkdtemp,rm,mkdir,writeFile,link,unlink,readdir,rmdir,open,statfs} from 'node:fs/promises';
import {resolve,join,dirname,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {createBackupStage,markRestoreTarget,finishRestoreTarget} from './backup-staging.ts';
import {unsealBackupFile,assertBackupPassphrase} from './backup-crypto.ts';
import {inspectBackupPayload,validateBackupDrafts} from './backup-format.ts';
import {validateSnapshotFile} from './backup-validate.ts';
import {contentHash} from './canonical.ts';
import {openStore} from './store.ts';
import {inactivateBackup} from './backup-state.ts';

const markerText='AI-Collaboration-Board local data\n';
const same=(a:string,b:string)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
async function absent(path:string){try{await lstat(path);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return;throw error;}throw Error('BACKUP_TARGET_EXISTS');}
async function privateRoot(path:string){const root=resolve(path),info=await lstat(root),marker=join(root,'.acb-data'),m=await lstat(marker);if(!info.isDirectory()||info.isSymbolicLink()||!same(await realpath(root),root)||!m.isFile()||m.isSymbolicLink()||await readFile(marker,'utf8')!==markerText)throw Error('BACKUP_PRIVATE_ROOT_REQUIRED');return root;}
async function extract(file:string,offset:number,length:number,sha:string,target:string){let bytes=0;const digest=createHash('sha256');await pipeline(createReadStream(file,{start:offset,end:offset+length-1}),new Transform({transform(chunk,_,done){bytes+=chunk.length;digest.update(chunk);done(null,chunk);},flush(done){done(bytes===length&&digest.digest('hex')===sha?undefined:Error('BACKUP_CHECKSUM_MISMATCH'));}}),createWriteStream(target,{flags:'wx',mode:0o600}));const fd=await open(target,'r+');try{await fd.sync();}finally{await fd.close();}}
/** Restore only into a new direct child of an already private app root. Never switch the running app. */
export async function restorePhysicalBackup(source:string,privateDirectory:string,target:string,password:string,options:{assertAllowed?:()=>void|Promise<void>;beforeReady?:()=>void|Promise<void>}={}){
 await options.assertAllowed?.();assertBackupPassphrase(password);const root=await privateRoot(privateDirectory),destination=resolve(target);if(!same(dirname(destination),root)||!basename(destination)||basename(destination).startsWith('.'))throw Error('BACKUP_ISOLATED_TARGET_REQUIRED');await absent(destination);
 const size=(await lstat(source)).size,free=await statfs(root,{bigint:true});if(free.bavail*free.bsize<BigInt(size)*3n+16n*1024n*1024n)throw Error('BACKUP_SPACE_REQUIRED');
 const stage=await createBackupStage(root,'restore');let reserved=false;const published:string[]=[];
 try{
  const payload=join(stage,'payload.bin'),database=join(stage,'board.sqlite'),drafts=join(stage,'recovered-drafts.json');await unsealBackupFile(source,payload,password);const {manifest,database_offset,drafts_offset}=await inspectBackupPayload(payload);
  await extract(payload,database_offset,manifest.database.byte_length,manifest.database.sha256,database);await extract(payload,drafts_offset,manifest.drafts.byte_length,manifest.drafts.sha256,drafts);
  const descriptor=await validateSnapshotFile(database,{schemaVersion:manifest.database.schema_version});if(contentHash(descriptor)!==contentHash(manifest.database))throw Error('BACKUP_CHECKSUM_MISMATCH');const raw=await readFile(drafts);if(contentHash(validateBackupDrafts(raw))!==contentHash(manifest.drafts))throw Error('INVALID_BACKUP_DRAFTS');let draft:any;try{draft=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw Error('INVALID_BACKUP_DRAFTS');}if(!draft||draft.owner!==manifest.drafts.owner_id||!draft.drafts||typeof draft.drafts!=='object'||Array.isArray(draft.drafts))throw Error('INVALID_BACKUP_DRAFTS');
  const store=openStore(database);let state;try{if(store.identity.owner_id!==manifest.drafts.owner_id)throw Error('BACKUP_DRAFT_OWNER_MISMATCH');state=inactivateBackup(store);store.db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE)');}finally{store.close();}
  const restored=await validateSnapshotFile(database),report={format_version:1 as const,backup_id:manifest.backup_id,restored_at:new Date().toISOString(),...state,source_database:manifest.database,restored_database:restored,draft_records:manifest.drafts.records};await writeFile(join(stage,'drafts.json'),JSON.stringify({owner:draft.owner,drafts:{}}),{flag:'wx',mode:0o600});await writeFile(join(stage,'recovery-report.json'),JSON.stringify(report),{flag:'wx',mode:0o600});
  await options.assertAllowed?.();await privateRoot(root);try{await mkdir(destination,{mode:0o700});reserved=true;await markRestoreTarget(stage,destination);published.push('.acb-operation.json');}catch(error){if((error as NodeJS.ErrnoException).code==='EEXIST')throw Error('BACKUP_TARGET_EXISTS');throw error;}
  for(const name of ['board.sqlite','recovered-drafts.json','drafts.json','recovery-report.json']){await link(join(stage,name),join(destination,name));published.push(name);}
  // An incomplete directory has no app marker, so normal startup refuses it.
  await options.beforeReady?.();await options.assertAllowed?.();writeFileSync(join(destination,'.acb-data'),markerText,{flag:'wx',mode:0o600});published.push('.acb-data');await finishRestoreTarget(destination);return report;
 }catch(error){if(reserved){const info=await lstat(destination);if(!info.isSymbolicLink()&&info.isDirectory()&&same(await realpath(destination),destination)){const names=await readdir(destination);if(names.every(name=>published.includes(name))){for(const name of published)await unlink(join(destination,name));await rmdir(destination);}}}throw error;
 }finally{if(!same(dirname(resolve(stage)),root)||!basename(stage).startsWith('restore-stage-')||(await lstat(stage)).isSymbolicLink()||!same(await realpath(stage),stage))throw Error('BACKUP_STAGING_CHANGED');await rm(stage,{recursive:true,force:true});}
}
