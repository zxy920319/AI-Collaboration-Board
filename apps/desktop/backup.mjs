import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join,isAbsolute} from 'node:path';
import {randomUUID} from 'node:crypto';

export function createBackupChannel(child,{timeout=300000}={}){
 const pending=new Map();
 const fail=()=>{for(const job of pending.values()){clearTimeout(job.timer);job.reject(Error('BACKUP_RESULT_UNKNOWN'));}pending.clear();};
 child.on('message',message=>{if(message?.channel!=='acb-backup')return;const job=pending.get(message.id);if(!job)return;pending.delete(message.id);clearTimeout(job.timer);if(message.error)job.reject(Error(/^[A-Z_]{1,80}$/.test(message.error)?message.error:'BACKUP_UNAVAILABLE'));else job.resolve(message.data);});child.once('exit',fail);child.once('disconnect',fail);
 return (input,{ownerSessionHash}={})=>new Promise((resolve,reject)=>{if(!child.connected||pending.size>=32){reject(Error('BACKUP_UNAVAILABLE'));return;}const id=randomUUID(),timer=setTimeout(()=>{pending.delete(id);reject(Error('BACKUP_RESULT_UNKNOWN'));},timeout);pending.set(id,{resolve,reject,timer});child.send({channel:'acb-backup',id,input,owner_session_hash:ownerSessionHash},error=>{if(error){const job=pending.get(id);if(job){clearTimeout(job.timer);pending.delete(id);job.reject(Error('BACKUP_RESULT_UNKNOWN'));}}});});
}
export async function chooseNativeBackup(action,filename){
 if(process.platform!=='win32'||!['create','restore'].includes(action)||!/^[a-z0-9.-]{1,120}$/.test(filename))throw Error('CAPABILITY_UNAVAILABLE');
 const script=`$ErrorActionPreference='Stop'\n[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)\nAdd-Type -AssemblyName System.Windows.Forms\n$dialog=New-Object System.Windows.Forms.${action==='create'?'SaveFileDialog':'OpenFileDialog'}\n$dialog.FileName='${filename}'\n$dialog.Filter='Encrypted backup / 加密备份|*.acb'\n${action==='create'?'$dialog.OverwritePrompt=$true':'$dialog.Multiselect=$false; $dialog.CheckFileExists=$true'}\ntry { if($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { @{path=$dialog.FileName} | ConvertTo-Json -Compress } else { @{path=$null} | ConvertTo-Json -Compress } } finally { $dialog.Dispose() }`;
 try{const result=await promisify(execFile)(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-STA','-Command',script],{windowsHide:true,maxBuffer:16384});const path=JSON.parse(result.stdout).path;return typeof path==='string'?path:null;}catch{throw Error('CAPABILITY_UNAVAILABLE');}
}
/** Browser supplies no filesystem paths. Every file authority comes from the native chooser. */
export function createNativeBackupBinding({requireOwner,request,choose=chooseNativeBackup}){
 let busy=false;
 return async(source,input)=>{
  await requireOwner(source);if(!input||typeof input!=='object'||Array.isArray(input))throw Error('INVALID_BACKUP_OPERATION');
  const fields=input.action==='list'?['action']:input.action==='drafts'?['action','folder']:['create','restore'].includes(input.action)?['action','password']:[];
  if(!fields.length||Object.keys(input).length!==fields.length||fields.some(k=>!Object.hasOwn(input,k)))throw Error('INVALID_BACKUP_OPERATION');
  if(input.action==='list')return request(input);if(input.action==='drafts'){if(typeof input.folder!=='string'||!/^recovered-[a-f0-9-]{36}$/.test(input.folder))throw Error('INVALID_BACKUP_OPERATION');return request(input);}
  if(typeof input.password!=='string'||[...input.password].length<12||Buffer.byteLength(input.password)>1024)throw Error('INVALID_BACKUP_PASSPHRASE');if(busy)throw Error('BACKUP_IN_PROGRESS');busy=true;
  try{const file=await choose(input.action,'collaboration-backup-'+new Date().toISOString().slice(0,10)+'.acb');if(file===null)return {saved:false};if(typeof file!=='string'||!isAbsolute(file))throw Error('INVALID_BACKUP_LOCATION');await requireOwner(source);const result=await request({action:input.action,password:input.password,file});await requireOwner(source);return result;}finally{busy=false;}
 };
}
