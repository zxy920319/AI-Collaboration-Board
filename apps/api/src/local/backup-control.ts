import {lstat,realpath,readFile,readdir} from 'node:fs/promises';
import {resolve,join,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import type {Store} from './store.ts';
import {createPhysicalBackup} from './backup-package.ts';
import {restorePhysicalBackup} from './backup-restore.ts';
import {validateBackupDrafts} from './backup-format.ts';

const folderPattern=/^recovered-[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
/** Private parent/child channel only. Never register as a web endpoint. */
export function createBackupControl(store:Store,dataDirectory:string){
 const root=resolve(dataDirectory);let busy=false;
 async function bounded(file:string,max:number){const info=await lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size>max)throw Error('INVALID_BACKUP_RECORD');const bytes=await readFile(file);if(bytes.length>max)throw Error('INVALID_BACKUP_RECORD');return bytes;}
 async function recovery(folder:string){if(typeof folder!=='string'||!folderPattern.test(folder))throw Error('INVALID_BACKUP_OPERATION');const path=join(root,folder),info=await lstat(path);if(!info.isDirectory()||info.isSymbolicLink()||(await realpath(path)).toLowerCase()!==path.toLowerCase()||await bounded(join(path,'.acb-data'),100).then(b=>b.toString())!=='AI-Collaboration-Board local data\n')throw Error('INVALID_BACKUP_RECORD');const report=JSON.parse((await bounded(join(path,'recovery-report.json'),100000)).toString('utf8'));if(report.format_version!==1||report.runtime!=='inactive'||report.requires_reauthentication!==true||report.drafts_auto_replayed!==false)throw Error('INVALID_BACKUP_RECORD');return {folder,report};}
 async function list(){const folders=(await readdir(root)).filter(n=>folderPattern.test(n));if(folders.length>100)throw Error('BACKUP_RECOVERY_LIMIT');const recoveries=[];for(const folder of folders)try{recoveries.push(await recovery(folder));}catch{/* Incomplete targets are not advertised as ready. */}return {busy,recoveries};}
 return async(input:any,assertAllowed:()=>void=()=>{}):Promise<any>=>{
  assertAllowed();
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('INVALID_BACKUP_OPERATION');const fields=input.action==='list'?['action']:input.action==='drafts'?['action','folder']:['create','restore'].includes(input.action)?['action','file','password']:[];
  if(!fields.length||Object.keys(input).length!==fields.length||fields.some(k=>!Object.hasOwn(input,k)))throw Error('INVALID_BACKUP_OPERATION');
  if(input.action==='list')return list();
  if(input.action==='drafts'){await recovery(input.folder);const bytes=await bounded(join(root,input.folder,'recovered-drafts.json'),8*1024*1024);validateBackupDrafts(bytes);return JSON.parse(bytes.toString('utf8'));}
  if(typeof input.file!=='string'||input.file!==resolve(input.file)||typeof input.password!=='string'||input.password.length>1024)throw Error('INVALID_BACKUP_OPERATION');if(busy)throw Error('BACKUP_IN_PROGRESS');busy=true;
  try{
   if(input.action==='create'){const result=await createPhysicalBackup(store,root,input.file,input.password,{assertAllowed,readDrafts:async()=>{let live:Buffer;try{live=await bounded(join(root,'drafts.json'),2*1024*1024);}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;live=Buffer.from(JSON.stringify({owner:store.identity.owner_id,drafts:{}}));}validateBackupDrafts(live);let prior:Buffer;try{prior=await bounded(join(root,'recovered-drafts.json'),8*1024*1024);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return live;throw error;}validateBackupDrafts(prior);const active=JSON.parse(live.toString('utf8')),original=JSON.parse(prior.toString('utf8')),history=[...(original.history??[])];if(Object.keys(original.drafts).length)history.push({owner:original.owner,drafts:original.drafts});const combined=Buffer.from(JSON.stringify({...active,history}));if(combined.length>8*1024*1024)throw Error('BACKUP_DRAFT_HISTORY_LIMIT');validateBackupDrafts(combined);return combined;}});return {saved:true,filename:basename(input.file),report:result};}
   if((await list()).recoveries.length>=100)throw Error('BACKUP_RECOVERY_LIMIT');const folder='recovered-'+randomUUID(),report=await restorePhysicalBackup(input.file,root,join(root,folder),input.password,{assertAllowed});return {saved:true,filename:basename(input.file),folder,report};
  }finally{busy=false;}
 };
}
