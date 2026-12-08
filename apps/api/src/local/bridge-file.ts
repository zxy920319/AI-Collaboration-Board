import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

export function publishBridge(directory:string, origin:string):()=>void {
  const startedAt = process.platform==='win32'
    ? execFileSync(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',`(Get-Process -Id ${process.pid}).StartTime.ToUniversalTime().ToString('o')`],{encoding:'utf8',windowsHide:true}).trim()
    : new Date(Date.now()-process.uptime()*1000).toISOString();
  const path = join(directory,'bridge.json');
  const temporary = join(directory,randomUUID()+'.tmp');
  const body = JSON.stringify({protocol:'acb-local/1',origin,pid:process.pid,started_at:startedAt,instance_id:randomUUID()});
  writeFileSync(temporary,body,{flag:'wx',mode:0o600});
  try { renameSync(temporary,path); }
  finally { try { unlinkSync(temporary); } catch {} }
  return () => {
    try { if(readFileSync(path,'utf8')===body)unlinkSync(path); }
    catch(error) { if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error; }
  };
}
