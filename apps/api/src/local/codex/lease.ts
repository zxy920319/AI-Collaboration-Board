import {spawn} from 'node:child_process';
import {realpathSync} from 'node:fs';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
/** The native OS owns exclusivity; stale files and caller booleans grant nothing. */
export async function acquireNativeFileLease(directory:string,name:string,conflictCode:string){
 if(process.platform!=='win32')throw new Error('CAPABILITY_UNAVAILABLE');const root=realpathSync(directory),powershell=join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
 const script=String.raw`$ErrorActionPreference='Stop'
try {
 $path=[Console]::ReadLine() | ConvertFrom-Json
 $file=[System.IO.File]::Open($path,[System.IO.FileMode]::OpenOrCreate,[System.IO.FileAccess]::ReadWrite,[System.IO.FileShare]::None)
 [Console]::WriteLine('ACQUIRED')
 [Console]::ReadLine() | Out-Null
 $file.Dispose()
} catch {
 [Console]::WriteLine('THREAD_WRITER_CONFLICT')
 exit 2
}`;
 const child=spawn(powershell,['-NoProfile','-NonInteractive','-Command',script],{stdio:['pipe','pipe','pipe'],windowsHide:true}),lines=createInterface({input:child.stdout});child.stderr.on('data',()=>{});child.stdin.on('error',()=>{});let resolveClosed!:()=>void;const closed=new Promise<void>(resolve=>{resolveClosed=resolve;});child.once('exit',()=>{lines.close();resolveClosed();});child.once('error',()=>resolveClosed());
 let timer:ReturnType<typeof setTimeout>|undefined;try{const ready=new Promise<void>((resolve,reject)=>{lines.once('line',line=>line==='ACQUIRED'?resolve():reject(new Error(conflictCode)));child.once('error',()=>reject(new Error('CAPABILITY_UNAVAILABLE')));child.once('exit',()=>reject(new Error(conflictCode)));timer=setTimeout(()=>reject(new Error('CAPABILITY_UNAVAILABLE')),10000);});child.stdin.write(JSON.stringify(join(root,name))+'\n');await ready;return {process:child,closed,async close(){child.stdin.end('release\n');let deadline:ReturnType<typeof setTimeout>|undefined;try{await Promise.race([closed,new Promise<void>(resolve=>{deadline=setTimeout(()=>{child.kill();resolve();},3000);})]);}finally{clearTimeout(deadline);}}};}catch(error){child.kill();throw error;}finally{clearTimeout(timer);}
}
export type CodexLease=Awaited<ReturnType<typeof acquireNativeFileLease>>;

export const acquireCodexLease=(directory:string)=>acquireNativeFileLease(directory,'app-server.writer.lock','THREAD_WRITER_CONFLICT');
