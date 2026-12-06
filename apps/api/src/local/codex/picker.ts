import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join} from 'node:path';
const execute=promisify(execFile);
/** Native dialog chooses the path; HTTP callers supply only purpose/access. */
export async function pickNativeDirectory(access:'read'|'read_write'):Promise<string|null>{
 if(process.platform!=='win32')throw new Error('CAPABILITY_UNAVAILABLE');const script=String.raw`$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$dialog=New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description='Choose a Codex workspace / 选择 Codex 工作目录'
$dialog.ShowNewFolderButton=$false
try { if($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { @{path=$dialog.SelectedPath} | ConvertTo-Json -Compress } else { @{path=$null} | ConvertTo-Json -Compress } } finally { $dialog.Dispose() }
`;try{const result=await execute(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-STA','-Command',script],{windowsHide:true,maxBuffer:16384});const path=JSON.parse(result.stdout).path;return typeof path==='string'?path:null;}catch{throw new Error('CAPABILITY_UNAVAILABLE');}
}
