import {registerWorkbenchBindings} from './workbench-bindings.mjs';
import {acquireNativeFileLease} from '../api/dist/local/codex/lease.js';
import {spawn,execFile} from 'node:child_process';
import {randomUUID,randomBytes,createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {existsSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {chromium} from 'playwright-core';
import {secureDataDirectory} from '../api/dist/local/secrets.js';
import {createDraftFile} from './drafts.mjs';
import {createPendingDraftClaims} from './pending-draft-claims.mjs';
import {createBackgroundClaims} from './background-claims.mjs';
import {saveNativeExport} from './export-file.mjs';
import {createBackupChannel,createNativeBackupBinding} from './backup.mjs';
import {disableProfilePasswordSaving} from './profile-privacy.mjs';

const repository=resolve(import.meta.dirname,'../..');
export function browserExecutable() {
  for(const path of [join(process.env['ProgramFiles(x86)']??'C:\\Program Files (x86)','Microsoft','Edge','Application','msedge.exe'),join(process.env.ProgramFiles??'C:\\Program Files','Google','Chrome','Application','chrome.exe')])
    if(existsSync(path))return path;
  throw new Error('SUPPORTED_BROWSER_REQUIRED');
}
export async function startRuntime({dataDirectory,codexBinary,serverEntry,startupTimeoutMs=15000,upgradeTimeoutMs=300000,background=false,port=0,beforeStart}) {
  if(!serverEntry)secureDataDirectory(resolve(dataDirectory));
  const dataLease=await acquireNativeFileLease(resolve(dataDirectory),'.acb-runtime-lock','LOCAL_WORKBENCH_BUSY');
  try{beforeStart?.();}catch(error){await dataLease.close();throw error;}
  const pairingCode=randomBytes(32).toString('hex');
  const env={...process.env,WITCHUP_DATA_DIR:resolve(dataDirectory),ACB_DATA_DIR:resolve(dataDirectory),HOST:'127.0.0.1',PORT:String(port),...(background?{WITCHUP_BACKGROUND:'1'}:{})};delete env.DATABASE_URL;if(codexBinary){env.WITCHUP_CODEX_BINARY=resolve(codexBinary);env.ACB_CODEX_BINARY=resolve(codexBinary);}
  const child=spawn(process.execPath,[serverEntry??join(repository,'apps/api/dist/server.js')],{cwd:repository,env,stdio:['pipe','pipe','pipe','ipc'],windowsHide:true});
  child.once('exit',()=>void dataLease.close());
  void dataLease.closed.then(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill();});
  const backup=createBackupChannel(child);
  const exited=once(child,'exit');let errors='';child.stderr.on('data',data=>{errors=(errors+data).slice(-8192);});
  const startupError=()=>{const code=errors.match(/Local application startup failed: ([A-Z_]{1,80})\./)?.[1];return Error(code??'LOCAL_STARTUP_FAILED');};
  const lines=createInterface({input:child.stdout});
  let timer,upgradeTimer,onProgress;
  try {
    if(!Number.isSafeInteger(startupTimeoutMs)||startupTimeoutMs<10||startupTimeoutMs>3600000||!Number.isSafeInteger(upgradeTimeoutMs)||upgradeTimeoutMs<startupTimeoutMs||upgradeTimeoutMs>3600000)throw Error('INVALID_STARTUP_TIMEOUT');
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('LOCAL_STARTUP_TIMEOUT')),startupTimeoutMs);onProgress=message=>{if(message?.channel!=='acb-startup'||!['preflight','upgrade','ready'].includes(message.phase)||upgradeTimer)return;clearTimeout(timer);upgradeTimer=setTimeout(()=>reject(Error('LOCAL_UPGRADE_TIMEOUT')),upgradeTimeoutMs);};child.on('message',onProgress);});
    const listening=once(lines,'line');
    child.stdin.write(JSON.stringify({pairing_code:pairingCode})+'\n');
    const [line]=await Promise.race([listening,exited.then(()=>{throw startupError();}),deadline]);
    const info=JSON.parse(line);
    if(info.host!=='127.0.0.1'||!Number.isInteger(info.port)||info.port<1||info.port>65535||!['en','zh-CN'].includes(info.locale))throw new Error('INVALID_LISTENER');
    const origin=`http://127.0.0.1:${info.port}`;
    return {origin,pairingCode,ownerId:info.owner_id,locale:info.locale,child,backup,async stop(){
      if(child.exitCode!==null||child.signalCode!==null){await dataLease.close();return;}
      child.stdin.end();let shutdown;
      try {await Promise.race([exited,new Promise((_,reject)=>{shutdown=setTimeout(()=>reject(new Error('LOCAL_SHUTDOWN_TIMEOUT')),10000);})]);}
      finally {clearTimeout(shutdown);if(child.exitCode===null&&child.signalCode===null)child.kill();await dataLease.close();}
    }};
  }catch(error){child.kill();await dataLease.close();throw error;}
  finally {clearTimeout(timer);clearTimeout(upgradeTimer);if(onProgress)child.removeListener('message',onProgress);lines.close();}
}
const preparedBrowsers=new WeakMap();
function workbenchProfile(dataDirectory,profileDirectory){
  const id=createHash('sha256').update(resolve(dataDirectory)).digest('hex').slice(0,16);
  return resolve(profileDirectory??join(dirname(resolve(dataDirectory)),'browser-'+id));
}
/** Prepare only the app-owned browser; no route, cookie pairing or native API is active yet. */
export async function prepareWorkbench({dataDirectory,headless=false,profileDirectory,viewport={width:1440,height:1000}}={}) {
  const profile=workbenchProfile(dataDirectory,profileDirectory);
  secureDataDirectory(profile);
  disableProfilePasswordSaving(profile);
  const context=await chromium.launchPersistentContext(profile,{executablePath:browserExecutable(),headless,viewport,acceptDownloads:false,serviceWorkers:'block',chromiumSandbox:true,args:headless?['--enable-automation']:[]});
  const state={dataDirectory:resolve(dataDirectory),profile,runtime:null,claimed:false,context};
  try{
    await context.route('**/*',async route=>{
      const runtime=state.runtime;
      if(!runtime||runtime.child.exitCode!==null||runtime.child.signalCode!==null||new URL(route.request().url()).origin!==runtime.origin)await route.abort('blockedbyclient');
      else await route.continue();
    });
    const prepared=Object.freeze({context,close:()=>context.close()});preparedBrowsers.set(prepared,state);return prepared;
  }catch(error){await context.close().catch(()=>{});throw error;}
}
export async function openWorkbench(runtime,{dataDirectory,headless=false,profileDirectory,viewport={width:1440,height:1000},chooseExportFile,chooseBackupFile,prepared}={}) {
  prepared??=await prepareWorkbench({dataDirectory,headless,profileDirectory,viewport});
  const state=preparedBrowsers.get(prepared);
  if(!state||state.claimed||state.dataDirectory!==resolve(dataDirectory)||state.profile!==workbenchProfile(dataDirectory,profileDirectory)){
    if(state&&!state.claimed)await prepared.close().catch(()=>{});
    throw Error('INVALID_PREPARED_WORKBENCH');
  }
  state.claimed=true;state.runtime=runtime;
  const {context,profile}=state;
  const alive=()=>runtime.child.exitCode===null&&runtime.child.signalCode===null;
  const onExit=()=>{void context.close().catch(()=>{});};runtime.child.once('exit',onExit);
  context.once('close',()=>runtime.child.removeListener('exit',onExit));
  try {
    if(!alive())throw new Error('LOCAL_STARTUP_FAILED');
    // This profile belongs exclusively to this app, never to the user's browser.
    await context.clearCookies();
    const existing=await context.request.get(runtime.origin+'/api/v1/local/app',{maxRedirects:0});
    let owner;
    if(existing.status()!==200) {
    if(existing.status()!==401)throw new Error('LOCAL_PAIRING_FAILED');
    const nonce=await context.request.get(runtime.origin+'/api/v1/auth/csrf',{maxRedirects:0});
    if(!nonce.ok())throw new Error('LOCAL_PAIRING_FAILED');
    const csrf=(await nonce.json()).data.csrf_token;
    const auth=await context.request.post(runtime.origin+'/api/v1/local/bootstrap',{headers:{Origin:runtime.origin,'X-CSRF-Token':csrf},data:{pairing_code:runtime.pairingCode,locale:runtime.locale},maxRedirects:0});
    if(auth.status()!==201)throw new Error('LOCAL_PAIRING_FAILED');
    owner=(await auth.json()).data.owner_id;
    }
    owner??=runtime.ownerId;
    const {recoveredWorkspaces}=await registerWorkbenchBindings(runtime,{context,dataDirectory,owner,chooseExportFile,chooseBackupFile,openRecovery:async recoveredDirectory=>{const childRuntime=await startRuntime({dataDirectory:recoveredDirectory});let childWorkbench;try{childWorkbench=await openWorkbench(childRuntime,{dataDirectory:recoveredDirectory,headless,viewport,profileDirectory:join(resolve(dataDirectory),'recovery-browser-'+recoveredDirectory.slice(-36))});}catch(error){await childRuntime.stop();throw error;}return {runtime:childRuntime,workbench:childWorkbench};}});
    const page=context.pages()[0]??await context.newPage();
    await page.goto(runtime.origin);
    return {context,page,profile,recoveredWorkspaces};
  }catch(error){await context.close();throw error;}
}
