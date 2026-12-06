import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join,dirname,basename,isAbsolute} from 'node:path';
import {existsSync,lstatSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
export async function chooseNativeExport(filename){
 if(process.platform!=='win32'||!/^[a-z0-9.-]{1,120}$/.test(filename))throw Error('CAPABILITY_UNAVAILABLE');
 const script=`$ErrorActionPreference='Stop'\n[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)\nAdd-Type -AssemblyName System.Windows.Forms\n$dialog=New-Object System.Windows.Forms.SaveFileDialog\n$dialog.FileName='${filename}'\n$dialog.Filter='Export files / 导出文件|*.json;*.md'\n$dialog.OverwritePrompt=$true\ntry { if($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { @{path=$dialog.FileName} | ConvertTo-Json -Compress } else { @{path=$null} | ConvertTo-Json -Compress } } finally { $dialog.Dispose() }`;
 try{const result=await promisify(execFile)(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-STA','-Command',script],{windowsHide:true,maxBuffer:16384});const path=JSON.parse(result.stdout).path;return typeof path==='string'?path:null;}catch{throw Error('CAPABILITY_UNAVAILABLE');}
}
export async function saveNativeExport(bytes,filename,choose=chooseNativeExport,check=async()=>{}){
 if(!Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>10*1024*1024)throw Error('PAYLOAD_TOO_LARGE');
 const target=await choose(filename);if(target===null)return {saved:false,filename:null};if(typeof target!=='string'||!isAbsolute(target)||existsSync(target)&&(!lstatSync(target).isFile()||lstatSync(target).isSymbolicLink()))throw Error('INVALID_EXPORT_LOCATION');await check();
 const temporary=join(dirname(target),'acb-export-'+randomUUID()+'.tmp');try{const fd=openSync(temporary,'wx',0o600);try{writeFileSync(fd,bytes);fsyncSync(fd);}finally{closeSync(fd);}renameSync(temporary,target);}catch(error){try{unlinkSync(temporary);}catch{}throw error;}return {saved:true,filename:basename(target)};
}
