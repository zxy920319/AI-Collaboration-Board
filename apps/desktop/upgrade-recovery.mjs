import {lstat,readdir,readFile,realpath} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {withUpgradePointManager} from '../api/dist/local/upgrade-points.js';
import {assertUpgradeRoot} from '../api/dist/local/upgrade-lease.js';
import {SecretVault} from '../api/dist/local/secrets.js';
import {chooseUpgradeRecovery,notifyUpgradeRecovery,withUpgradeProgress} from './upgrade-recovery-dialog.mjs';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const folderPattern=/^recovered-[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const recoverable=new Set(['UPGRADE_RETENTION_LIMIT','UPGRADE_RECOVERY_AREA_INVALID','UPGRADE_IDENTITY_REQUIRED','UPGRADE_IDENTITY_CHANGED','BACKUP_SCHEMA_MISMATCH','BACKUP_SCHEMA_UNSUPPORTED','BACKUP_DATABASE_INVALID','BACKUP_GRAPH_INVALID','BACKUP_GRAPH_LIMIT','BACKUP_CHECKSUM_MISMATCH','BACKUP_IMAGE_INVALID','BACKUP_SOURCE_CHANGED','UNSUPPORTED_SCHEMA','TOKEN_PEPPER_MISSING','INVALID_TOKEN_PEPPER']);
const reasons={
 UPGRADE_POINT_KEY_MISSING:'原升级恢复密钥缺失，请保留原数据和密钥文件，不要重建。\nThe original upgrade recovery key is missing. Keep the original data and key files; do not recreate it.',
 UPGRADE_POINT_KEY_INVALID:'原恢复密钥格式不正确，原件已保留。\nThe original recovery key format is invalid. Original recovery material is kept.',
 UPGRADE_POINT_CHANGED:'恢复点已变化，请重新选择。\nThe recovery point changed. Select it again.',
 UPGRADE_POINT_CHECKSUM_MISMATCH:'恢复点内容校验不符，原件已保留。\nThe recovery point checksum differs. Original material is kept.',
 UPGRADE_POINT_IDENTITY_MISMATCH:'恢复点来源身份不符，未生成副本。\nThe recovery point source identity differs. No copy was published.',
 UPGRADE_POINT_ARCHIVE_EXISTS:'归档位置已有不同内容，未覆盖任何文件。\nDifferent archive material already exists. No file was overwritten.',
 UPGRADE_RECOVERY_BUSY:'另一个启动或管理操作正在进行，请稍后重试。\nAnother startup or management operation is active. Retry later.',
 BACKUP_TARGET_EXISTS:'副本位置已有内容，未覆盖。\nThe recovery destination already exists. Nothing was overwritten.',
 BACKUP_SPACE_REQUIRED:'恢复所需空间不足，原件已保留。\nThere is insufficient recovery space. Original material is kept.'
};
export const upgradeRecoveryMessage=error=>Object.hasOwn(reasons,error?.message)?reasons[error.message]:'操作未完成，恢复数据已保留。请核对来源、密钥和可用空间。\nThe operation did not complete. Recovery material is kept. Check its source, key and available space.';
export async function readUpgradeBackupKey(directory){
 await assertUpgradeRoot(directory);const secrets=join(resolve(directory),'secrets'),file=join(secrets,'upgrade-backup-key.dpapi');
 try{
  const folder=await lstat(secrets),info=await lstat(file);if(!folder.isDirectory()||folder.isSymbolicLink()||(await realpath(secrets)).toLowerCase()!==secrets.toLowerCase()||!info.isFile()||info.isSymbolicLink()||info.size<1||info.size>1024*1024)throw Error('UPGRADE_POINT_KEY_INVALID');
 }catch(error){if(error.code==='ENOENT')throw Error('UPGRADE_POINT_KEY_MISSING');throw error;}
 const key=new SecretVault(directory).get('upgrade-backup-key');if(!/^[a-f0-9]{64}$/.test(key))throw Error('UPGRADE_POINT_KEY_INVALID');return key;
}
async function readyReport(directory,folder){
 if(typeof folder!=='string'||!folderPattern.test(folder))throw Error('INVALID_UPGRADE_POINT_OPERATION');
 const root=await assertUpgradeRoot(directory),target=join(root,folder);await assertUpgradeRoot(target);
 const file=join(target,'recovery-report.json'),info=await lstat(file),db=await lstat(join(target,'board.sqlite'));
 if(!info.isFile()||info.isSymbolicLink()||info.size>65536||!db.isFile()||db.isSymbolicLink()||db.size<1)throw Error('UPGRADE_RECOVERED_COPY_INVALID');
 let report;try{report=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readFile(file)));}catch{throw Error('UPGRADE_RECOVERED_COPY_INVALID');}
 if(report?.format_version!==1||typeof report.backup_id!=='string'||!uuid.test(report.backup_id)||typeof report.restored_at!=='string'||!Number.isFinite(Date.parse(report.restored_at))||report.runtime!=='inactive'||report.requires_reauthentication!==true||report.drafts_auto_replayed!==false)throw Error('UPGRADE_RECOVERED_COPY_INVALID');
 return {directory:target,folder,backup_id:report.backup_id,restored_at:report.restored_at};
}
export async function resolveReadyRecovery(directory,folder){return (await readyReport(directory,folder)).directory;}
export async function listReadyRecoveries(directory){
 const root=await assertUpgradeRoot(directory),result=[];
 for(const name of (await readdir(root)).filter(name=>folderPattern.test(name)).sort().slice(0,100))try{const {directory:_,...row}=await readyReport(root,name);result.push(row);}catch{/* Unready or modified folders are preserved, never opened implicitly. */}
 return result.sort((a,b)=>b.restored_at.localeCompare(a.restored_at));
}
export function decodeUpgradeChoice(value,catalogue,recoveries){
 if(!value||typeof value!=='object'||Array.isArray(value)||typeof value.action!=='string')throw Error('INVALID_UPGRADE_POINT_OPERATION');
 const indexed=['archive','restore','open_recovered'].includes(value.action),keys=Object.keys(value).sort().join(',');
 if(keys!==(indexed?'action,index':'action')||!['cancel','retry','archive','restore','open_recovered','next','previous','show_folder'].includes(value.action))throw Error('INVALID_UPGRADE_POINT_OPERATION');
 if(indexed&&(!Number.isSafeInteger(value.index)||value.index<0||value.index>=(value.action==='open_recovered'?recoveries.length:catalogue.points.length)))throw Error('INVALID_UPGRADE_POINT_OPERATION');
 if(value.action==='next'&&!catalogue.has_more||value.action==='previous'&&catalogue.offset<1)throw Error('INVALID_UPGRADE_POINT_OPERATION');
 if(value.action==='archive'&&catalogue.points[value.index].location!=='active')throw Error('INVALID_UPGRADE_POINT_OPERATION');
 return indexed?{action:value.action,index:value.index}:{action:value.action};
}
const select=row=>({id:row.id,location:row.location,etag:row.etag});
export async function manageUpgradeRecovery({dataDirectory,reason},dependencies={}){
 const withManager=dependencies.withManager??withUpgradePointManager,choose=dependencies.choose??chooseUpgradeRecovery,notify=dependencies.notify??notifyUpgradeRecovery,progress=dependencies.progress??withUpgradeProgress;
 return withManager(dataDirectory,{backupKey:()=> (dependencies.readKey??readUpgradeBackupKey)(dataDirectory)},async manager=>{
  let offset=0;
  for(;;){
   const catalogue=await manager.list({offset,limit:50}),recoveries=await (dependencies.recoveredList??listReadyRecoveries)(dataDirectory);
   const message=(reason==='UPGRADE_RETENTION_LIMIT'?'现有恢复点已满。归档保留内容，为下次升级腾出位置。\nThe retained points are full. Archive keeps their data and makes room for the next upgrade.':'当前工作区无法安全启动。可取回独立副本，不覆盖原工作区。\nThe workspace could not start safely. You can recover a separate copy without overwriting it.')+'\n恢复点仅包含数据库，本地暂存草稿保留原处。\nPoints contain the database only. Current editor drafts stay in the original folder.'+(catalogue.warnings.length?'\n部分恢复资料无法列出，已保留原处，可查看数据文件夹。\nSome recovery material could not be listed and is kept. You can inspect the data folder.':'');
   const choice=decodeUpgradeChoice(await choose({...catalogue,recoveries,message}),catalogue,recoveries);
   if(choice.action==='cancel'||choice.action==='retry')return choice;
   if(choice.action==='next'){offset+=50;continue;}if(choice.action==='previous'){offset=Math.max(0,offset-50);continue;}
   if(choice.action==='open_recovered'){const folder=recoveries[choice.index].folder;await resolveReadyRecovery(dataDirectory,folder);return {action:'open_recovered',folder};}
   if(choice.action==='show_folder'){if(dependencies.showFolder)await dependencies.showFolder(dataDirectory);else if(process.platform==='win32'){const child=spawn('explorer.exe',[resolve(dataDirectory)],{windowsHide:false,stdio:'ignore'});child.on('error',()=>{});}continue;}
   try{
    await progress(choice.action,()=>manager[choice.action](select(catalogue.points[choice.index])));
    await notify(choice.action==='archive'?'恢复点已归档保留。可选择重试启动。\nThe point is kept in the archive. You can choose Retry startup.':'已生成停用权限的独立副本，未覆盖原工作区。可另行选择副本并打开。\nAn inactive independent copy was recovered. The original workspace is unchanged. Select the copy separately to open it.');offset=0;
   }catch(error){await notify(upgradeRecoveryMessage(error));}
  }
 });
}
/** Choices are explicit; only a validated direct recovery child changes this launch's directory. */
export async function startDesktopSession({dataDirectory,start,open,prepare,manage=manageUpgradeRecovery}){
 let directory=dataDirectory;const profileParent=dirname(resolve(dataDirectory));
 for(;;){
  const profileDirectory=join(profileParent,'browser-'+createHash('sha256').update(resolve(directory)).digest('hex').slice(0,16));
  const options={dataDirectory:directory,profileDirectory};
  // Both outcomes are observed: a late successful side must be released even
  // when its partner has already failed. Recovery starts only after cleanup.
  const [started,preparation]=await Promise.allSettled([
   Promise.resolve().then(()=>start({dataDirectory:directory})),
   Promise.resolve().then(()=>prepare?.(options))
  ]);
  const prepared=preparation.status==='fulfilled'?preparation.value:undefined;
  const closePrepared=async()=>{try{await prepared?.close();}catch{}};
  let runtime;
  try{
   if(started.status==='rejected')throw started.reason;
   runtime=started.value;
  }catch(error){
   await closePrepared();
   if(!recoverable.has(error?.message))throw error;
   const choice=await manage({dataDirectory:directory,reason:error.message});
   if(choice?.action==='cancel')return {cancelled:true};if(choice?.action==='retry')continue;
   if(choice?.action==='open_recovered'){directory=await resolveReadyRecovery(directory,choice.folder);continue;}
   throw Error('INVALID_UPGRADE_POINT_OPERATION');
  }
  try{
   if(preparation.status==='rejected')throw preparation.reason;
   return {cancelled:false,dataDirectory:directory,runtime,workbench:await open(runtime,{...options,...(prepared?{prepared}:{})})};
  }catch(error){await closePrepared();try{await runtime.stop();}catch{}throw error;}
 }
}
