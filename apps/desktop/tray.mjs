import {spawn,execFile} from 'node:child_process';
import {EventEmitter} from 'node:events';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
export function openBrowser(url){if(!/^http:\/\/127\.0\.0\.1:[0-9]+(?:\/|$)/.test(url))throw Error('INVALID_LOCAL_URL');return new Promise((resolve,reject)=>execFile(join(process.env.SystemRoot??'C:\\Windows','System32','rundll32.exe'),['url.dll,FileProtocolHandler',url],{windowsHide:true},error=>error?reject(Error('EXTERNAL_BROWSER_UNAVAILABLE')):resolve()));}
export async function createTray() {
 const emitter=new EventEmitter();
 const powershell=join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
 const script=fileURLToPath(new URL('./tray.ps1',import.meta.url));
 const child=spawn(powershell,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',script],{
  windowsHide:true,stdio:['pipe','pipe','pipe']
 });
 const closed=new Promise(resolve=>child.once('close',resolve));
 const lines=createInterface({input:child.stdout});
 lines.on('line',line=>{
  if(['open','settings','quit','ready'].includes(line))emitter.emit(line);
 });
 child.stderr.resume();
 child.stdin.on('error',()=>{});

 try {
  await new Promise((resolve,reject)=>{
   function fail(cause) {
    clearTimeout(deadline);
    emitter.removeListener('ready',ready);
    reject(new Error('TRAY_UNAVAILABLE',{cause}));
   }
   function ready() {
    clearTimeout(deadline);
    resolve();
   }
   const deadline=setTimeout(()=>fail(new Error('Tray helper did not report readiness')),10000);
   emitter.once('ready',ready);
   child.once('error',fail);
   child.once('close',code=>fail(new Error('Tray helper exited with code '+code)));
  });
 } catch(error) {
  child.kill();
  throw error;
 }

 let closing;
 emitter.close=()=>{
  closing??=(async()=>{
   child.stdin.end('close\n');
   const deadline=setTimeout(()=>child.kill(),3000);
   try {await closed;}
   finally {clearTimeout(deadline);}
  })();
  return closing;
 };
 return emitter;
}
export function confirmQuit(){const script="Add-Type -AssemblyName System.Windows.Forms; [Console]::Write([System.Windows.Forms.MessageBox]::Show('Active tasks exist. Quit Witchup service? External Codex continues and can report later.','Witchup',[System.Windows.Forms.MessageBoxButtons]::YesNo,[System.Windows.Forms.MessageBoxIcon]::Question))";return new Promise(resolve=>execFile(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-Command',script],{windowsHide:true},(error,stdout)=>resolve(!error&&stdout.trim()==='Yes')));}
