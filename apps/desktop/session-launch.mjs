import {statSync,readdirSync} from 'node:fs';
import {join,isAbsolute} from 'node:path';
import {homedir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {execFile} from 'node:child_process';
import {detectCodex} from '@witchup/native-runtime/codex';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
/** Query just this ID. Never read conversation text or enumerate the sessions tree. */
export function lookupNativeSession(sessionId,{codexHome=process.env.CODEX_HOME??join(homedir(),'.codex')}={}){
 if(!uuid.test(sessionId))throw Error('INVALID_SESSION_ID');
 try{
  const files=readdirSync(codexHome).filter(n=>/^state_[0-9]+\.sqlite$/.test(n)).sort((a,b)=>Number(b.match(/[0-9]+/)[0])-Number(a.match(/[0-9]+/)[0])).slice(0,5);
  for(const name of files){let db;try{db=new DatabaseSync(join(codexHome,name),{readOnly:true});const row=db.prepare('SELECT rollout_path FROM threads WHERE id=? LIMIT 1').get(sessionId);if(row){if(typeof row.rollout_path!=='string'||!isAbsolute(row.rollout_path)||!statSync(row.rollout_path).isFile())return {available:false,reason:'SESSION_RECORD_MISSING'};return {available:true};}}catch(error){if(['EACCES','EPERM'].includes(error.code))return {available:false,reason:'SESSION_RECORD_DENIED'};}finally{db?.close();}}
  return {available:false,reason:files.length?'SESSION_RECORD_MISSING':'SESSION_METADATA_UNAVAILABLE'};
 }catch(error){return {available:false,reason:['EACCES','EPERM'].includes(error.code)?'SESSION_RECORD_DENIED':'SESSION_METADATA_UNAVAILABLE'};}
}
const powershell=()=>join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
async function ps(script,input){return new Promise((resolve,reject)=>{const child=execFile(powershell(),['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,encoding:'utf8',timeout:15000,maxBuffer:16384},(error,stdout)=>{if(error)reject(Error('SESSION_NATIVE_UNAVAILABLE'));else try{resolve(JSON.parse(stdout));}catch{reject(Error('SESSION_NATIVE_UNAVAILABLE'));}});child.stdin.end(JSON.stringify(input));});}
export async function inspectSessionWriter({sessionId,codexHome=process.env.CODEX_HOME??join(homedir(),'.codex'),binary,known}={}){
 if(!uuid.test(sessionId))throw Error('INVALID_SESSION_ID');if(process.platform!=='win32')throw Error('CAPABILITY_UNAVAILABLE');
 const result=await ps(`$ErrorActionPreference='Stop'; $i=[Console]::In.ReadToEnd()|ConvertFrom-Json
 if($i.known){try{$p=Get-Process -Id $i.known.pid -ErrorAction Stop;if($p.Path -eq $i.binary -and [Math]::Abs(($p.StartTime.ToUniversalTime()-[DateTime]::Parse($i.known.started_at).ToUniversalTime()).TotalSeconds) -lt 1){@{active=$true;knownAlive=$true;exact=$true}|ConvertTo-Json -Compress;exit 0}}catch{}}
 $directory=Join-Path $i.codexHome 'thread-writer-locks';if(-not (Test-Path -LiteralPath $directory -PathType Container)){@{reason='SESSION_ACTIVITY_UNCERTAIN'}|ConvertTo-Json -Compress;exit 0}
 $file=Join-Path $directory ($i.sessionId+'.lock');$stream=$null;$active=$false;$reason=$null
 try{if(Test-Path -LiteralPath $file){$stream=[IO.File]::Open($file,[IO.FileMode]::Open,[IO.FileAccess]::ReadWrite,[IO.FileShare]'ReadWrite,Delete');$stream.Lock(0,1);$stream.Unlock(0,1)}}catch [UnauthorizedAccessException]{$reason='SESSION_RECORD_DENIED'}catch [IO.IOException]{if(($_.Exception.HResult -band 65535) -in @(32,33)){$active=$true}elseif(($_.Exception.HResult -band 65535) -notin @(2,3)){$reason='SESSION_ACTIVITY_UNCERTAIN'}}finally{if($null -ne $stream){$stream.Dispose()}}
 @{active=$active;knownAlive=$false;exact=$true;reason=$reason}|ConvertTo-Json -Compress`,{binary,known,sessionId,codexHome});if(result.reason)throw Error(result.reason);return result;
}
async function inspect(binary,known,{sessionId}={}){return inspectSessionWriter({binary,known,sessionId});}
async function launch(input){
 // Only the validated UUID goes in ArgumentList; all paths arrive via JSON stdin.
 return ps(`$ErrorActionPreference='Stop'; $i=[Console]::In.ReadToEnd()|ConvertFrom-Json; if($env:TERM -eq 'dumb'){$env:TERM=$null}; $p=Start-Process -FilePath $i.binary -ArgumentList @('resume',$i.sessionId) -WorkingDirectory $i.cwd -PassThru; @{pid=$p.Id;started_at=$p.StartTime.ToUniversalTime().ToString('o')}|ConvertTo-Json -Compress`,input);
}
export function createSessionLauncher({detect=detectCodex,lookup=lookupNativeSession,inspect:inspectProcesses=inspect,launch:launchTerminal=launch}={}){
 const opened=new Map(),pending=new Set();
 return async function open({sessionId,cwd,check=async()=>{}}){
  if(!uuid.test(sessionId))throw Error('INVALID_SESSION_ID');const unavailable=reason=>({opened:false,availability:'unavailable',reason,native_session_id:sessionId});
  if(pending.has(sessionId))return unavailable('SESSION_ALREADY_OPEN');pending.add(sessionId);
  try{
   if(typeof cwd!=='string'||!isAbsolute(cwd))return unavailable('WORKING_DIRECTORY_MISSING');try{if(!statSync(cwd).isDirectory())return unavailable('WORKING_DIRECTORY_MISSING');}catch(error){return unavailable(['EACCES','EPERM'].includes(error.code)?'WORKING_DIRECTORY_DENIED':'WORKING_DIRECTORY_MISSING');}
   const {binary}=await detect();if(!binary)return unavailable('CODEX_NOT_FOUND');const record=await lookup(sessionId);if(!record.available)return unavailable(record.reason);
   const running=await inspectProcesses(binary,opened.get(sessionId),{sessionId});if(running.knownAlive)return unavailable('SESSION_ALREADY_OPEN');opened.delete(sessionId);if(running.active)return unavailable(running.exact?'SESSION_ALREADY_OPEN':'SESSION_ACTIVITY_UNCERTAIN');
   await check();const process=await launchTerminal({binary,sessionId,cwd});opened.set(sessionId,process);return {opened:true,availability:'opened',reason:null,native_session_id:sessionId};
  }catch(error){if(['UNAUTHENTICATED','DRAFT_SESSION_EXPIRED'].includes(error.message))throw error;return unavailable(['CAPABILITY_UNAVAILABLE','SESSION_ACTIVITY_UNCERTAIN','SESSION_RECORD_DENIED'].includes(error.message)?error.message:'SESSION_NATIVE_UNAVAILABLE');}finally{pending.delete(sessionId);}
 };
}
export const openOriginalSession=createSessionLauncher();
