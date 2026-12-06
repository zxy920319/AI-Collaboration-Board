import {lstat,realpath,readFile,writeFile,mkdtemp,readdir,rm,unlink} from 'node:fs/promises';
import {resolve,dirname,join,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {secureDataDirectory} from './secrets.ts';
type Kind='backup'|'restore'|'upgrade';
type Marker={version:1;id:string;pid:number;kind:Kind|'restore-target';root:string;directory:string;point_id:string|null};
const markerName='.acb-operation.json',uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i,same=(a:string,b:string)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const stageFiles=/^(?:\.acb-data|\.acb-operation\.json|(?:database\.sqlite|board\.sqlite|before\.sqlite)(?:-wal|-shm|-journal)?|payload\.bin|recovered-drafts\.json|drafts\.json|recovery-report\.json|point\.acb|point\.json|archive\.json|portable\.acb|\.(?:database\.sqlite|payload\.bin|before\.sqlite|portable\.acb)\.partial-[a-f0-9-]{36}(?:-wal|-shm|-journal)?)$/;
async function directory(path:string){const info=await lstat(path);return info.isDirectory()&&!info.isSymbolicLink()&&same(await realpath(path),resolve(path));}
async function marker(path:string,root:string){const file=join(path,markerName),info=await lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size>4096)throw Error('BACKUP_STAGING_REVIEW_REQUIRED');const m=JSON.parse(await readFile(file,'utf8')) as Marker;if(!m||m.version!==1||!uuid.test(m.id)||!Number.isSafeInteger(m.pid)||m.pid<1||!['backup','restore','upgrade','restore-target'].includes(m.kind)||!same(m.root,root)||m.directory!==basename(path)||m.point_id!==null&&!uuid.test(m.point_id))throw Error('BACKUP_STAGING_REVIEW_REQUIRED');return m;}
async function ownedRoot(root:string){if(!await directory(root))throw Error('BACKUP_PRIVATE_ROOT_REQUIRED');const file=join(root,'.acb-data'),info=await lstat(file);if(!info.isFile()||info.isSymbolicLink()||await readFile(file,'utf8')!=='AI-Collaboration-Board local data\n')throw Error('BACKUP_PRIVATE_ROOT_REQUIRED');}
const alive=(pid:number)=>{try{process.kill(pid,0);return true;}catch(error){return (error as NodeJS.ErrnoException).code!=='ESRCH';}};
export async function createBackupStage(privateDirectory:string,kind:Kind,options:{pointId?:string}={}){
 const root=resolve(privateDirectory);await ownedRoot(root);if(!['backup','restore','upgrade'].includes(kind)||options.pointId&&!uuid.test(options.pointId))throw Error('INVALID_BACKUP_OPERATION');const path=await mkdtemp(join(root,kind+'-stage-'));secureDataDirectory(path);const m:Marker={version:1,id:randomUUID(),pid:process.pid,kind,root,directory:basename(path),point_id:options.pointId??null};await writeFile(join(path,markerName),JSON.stringify(m),{flag:'wx',mode:0o600});return path;
}
export async function markRestoreTarget(stage:string,target:string){const root=dirname(resolve(stage));if(!same(dirname(resolve(target)),root)||!await directory(target))throw Error('BACKUP_ISOLATED_TARGET_REQUIRED');const m=await marker(stage,root);if(m.kind!=='restore'||m.pid!==process.pid)throw Error('BACKUP_STAGING_REVIEW_REQUIRED');await writeFile(join(target,markerName),JSON.stringify({...m,kind:'restore-target',directory:basename(target)}),{flag:'wx',mode:0o600});}
export async function finishRestoreTarget(target:string){await unlink(join(target,markerName));}
/** Remove only this process's exact marked stage, preserving unknown or reparse material. */
export async function discardCurrentBackupStage(path:string,kind:Kind){
 const absolute=resolve(path),root=dirname(absolute);await ownedRoot(root);
 if(!await directory(absolute)||!new RegExp('^'+kind+'-stage-[A-Za-z0-9]{6}$').test(basename(absolute)))throw Error('BACKUP_STAGING_REVIEW_REQUIRED');
 const m=await marker(absolute,root);if(m.kind!==kind||m.pid!==process.pid)throw Error('BACKUP_STAGING_REVIEW_REQUIRED');
 for(const name of await readdir(absolute)){const info=await lstat(join(absolute,name));if(!stageFiles.test(name)||!info.isFile()||info.isSymbolicLink())throw Error('BACKUP_STAGING_REVIEW_REQUIRED');}
 await rm(absolute,{recursive:true});
}
/** Conservative restart cleanup: a live/reused PID, unknown file or unmarked directory is always preserved. */
export async function cleanupInterruptedBackups(privateDirectory:string){
 const root=resolve(privateDirectory);await ownedRoot(root);let removed_stages=0,removed_targets=0;
 for(const name of await readdir(root)){
  const path=join(root,name);if(!await directory(path).catch(()=>false))continue;let m:Marker;try{m=await marker(path,root);}catch{continue;}if(alive(m.pid))continue;
  if(m.kind!=='restore-target'&&!new RegExp('^'+m.kind+'-stage-[A-Za-z0-9]{6}$').test(name))continue;
  const names=await readdir(path);let normal=true;for(const file of names){const info=await lstat(join(path,file));if(!info.isFile()||info.isSymbolicLink()){normal=false;break;}}if(!normal)continue;
  if(m.kind==='restore-target'&&names.includes('.acb-data')){if(await readFile(join(path,'.acb-data'),'utf8')==='AI-Collaboration-Board local data\n')await unlink(join(path,markerName));continue;}
  const allowed=m.kind==='restore-target'?/^(?:\.acb-operation\.json|board\.sqlite|recovered-drafts\.json|drafts\.json|recovery-report\.json)$/:stageFiles;
  if(names.some(file=>!allowed.test(file)))continue;
  if(m.kind==='upgrade'&&m.point_id){const area=join(root,'upgrade-points');try{await ownedRoot(area);for(const file of await readdir(area))if(new RegExp('^\\.upgrade-'+m.point_id+'\\.acb\\.partial-[a-f0-9-]{36}$').test(file)){const info=await lstat(join(area,file));if(info.isFile()&&!info.isSymbolicLink())await unlink(join(area,file));}}catch{/* Unknown recovery material is retained, never guessed at. */}}
  const absolute=resolve(path);if(!same(dirname(absolute),root)||!await directory(absolute))throw Error('BACKUP_STAGING_REVIEW_REQUIRED');await rm(absolute,{recursive:true});if(m.kind==='restore-target')removed_targets++;else removed_stages++;
 }
 return {removed_stages,removed_targets};
}
