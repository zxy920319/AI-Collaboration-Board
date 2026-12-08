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
export async function startRuntime({dataDirectory,codexBinary,serverEntry,startupTimeoutMs=15000,upgradeTimeoutMs=300000}) {
  if(!serverEntry)secureDataDirectory(resolve(dataDirectory));
  const dataLease=await acquireNativeFileLease(resolve(dataDirectory),'.acb-runtime-lock','LOCAL_WORKBENCH_BUSY');
  const pairingCode=randomBytes(32).toString('hex');
  const env={...process.env,WITCHUP_DATA_DIR:resolve(dataDirectory),ACB_DATA_DIR:resolve(dataDirectory),HOST:'127.0.0.1',PORT:'0'};delete env.DATABASE_URL;if(codexBinary){env.WITCHUP_CODEX_BINARY=resolve(codexBinary);env.ACB_CODEX_BINARY=resolve(codexBinary);}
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
    const drafts=createDraftFile(join(resolve(dataDirectory),'drafts.json'),owner),pendingClaims=createPendingDraftClaims(),draftPages=new WeakSet();
    function requireOrigin(source){if(!alive()||new URL(source.frame.url()).origin!==runtime.origin)throw new Error('INVALID_DRAFT_ORIGIN');}
    async function requireOwner(source) {
      requireOrigin(source);
      const challenge=randomBytes(32).toString('hex');
      const response=await context.request.get(runtime.origin+'/api/v1/local/app',{headers:{'X-Local-Challenge':challenge},maxRedirects:0});
      const expected=createHmac('sha256',runtime.pairingCode).update('native:'+challenge+':'+runtime.ownerId).digest('hex');
      const proof=response.headers()['x-local-proof'];
      if(!alive()||response.status()!==200||typeof proof!=='string'||proof.length!==expected.length||!timingSafeEqual(Buffer.from(proof),Buffer.from(expected)))throw new Error('DRAFT_SESSION_EXPIRED');
    }
    const backupRequest=async input=>{const cookies=await context.cookies(runtime.origin),session=cookies.find(cookie=>cookie.name==='session')?.value;if(!session)throw Error('DRAFT_SESSION_EXPIRED');return runtime.backup(input,{ownerSessionHash:createHash('sha256').update(session).digest('hex')});};
    const nativeBackup=createNativeBackupBinding({requireOwner,request:backupRequest,choose:chooseBackupFile});
    await context.exposeBinding('__acbBackup',nativeBackup);
    const recoveredWorkspaces=new Map();
    context.once('close',()=>{for(const child of recoveredWorkspaces.values()){void child.workbench.context.close().catch(()=>{}).finally(()=>child.runtime.stop());}});
    await context.exposeBinding('__acbOpenRecoveredWorkspace',async(source,folder)=>{
      await requireOwner(source);if(typeof folder!=='string'||!/^recovered-[a-f0-9-]{36}$/.test(folder))throw Error('INVALID_BACKUP_OPERATION');
      const results=await backupRequest({action:'list'});if(!results.recoveries.some(r=>r.folder===folder))throw Error('INVALID_BACKUP_RECORD');if(recoveredWorkspaces.has(folder)){await recoveredWorkspaces.get(folder).workbench.page.bringToFront();return {opened:true};}
      const recoveredDirectory=join(resolve(dataDirectory),folder),childRuntime=await startRuntime({dataDirectory:recoveredDirectory});let childWorkbench;
      try{childWorkbench=await openWorkbench(childRuntime,{dataDirectory:recoveredDirectory,headless,viewport,profileDirectory:join(resolve(dataDirectory),'recovery-browser-'+folder.slice(10))});}catch(error){await childRuntime.stop();throw error;}
      recoveredWorkspaces.set(folder,{runtime:childRuntime,workbench:childWorkbench});childWorkbench.context.once('close',()=>{recoveredWorkspaces.delete(folder);void childRuntime.stop();});return {opened:true};
    });
    const backgroundClaims=createBackgroundClaims(),recoveryClaims=createBackgroundClaims('recovery');
    let exporting=false;
    await context.exposeBinding('__acbExportFile',async(source,path)=>{
      await requireOwner(source);if(typeof path!=='string'||!/^\/(?:workspace\/export|projects\/[a-f0-9-]{36}\/export(?:\?format=markdown)?)$/.test(path))throw Error('INVALID_OPERATION');if(exporting)throw Error('EXPORT_IN_PROGRESS');exporting=true;
      try{const response=await context.request.get(runtime.origin+'/api/v1'+path,{maxRedirects:0});if(response.status()!==200){let code;try{code=(await response.json()).error?.code;}catch{}throw Error(code==='EXPORT_SOURCE_REVIEW_REQUIRED'?code:'EXPORT_UNAVAILABLE');}const raw=await response.body();if(raw.length>10*1024*1024)throw Error('PAYLOAD_TOO_LARGE');const markdown=path.endsWith('format=markdown');let bytes=raw;if(!markdown){const result=JSON.parse(raw.toString('utf8'));if(result?.data?.schema_version!==2||!Array.isArray(result.data.manifest)||!result.data.payload)throw Error('INVALID_RESPONSE');bytes=Buffer.from(JSON.stringify(result.data));}await requireOwner(source);const name='witchup-'+(path.startsWith('/workspace/')?'workspace':'project')+'-'+new Date().toISOString().slice(0,10)+(markdown?'.md':'.json');return await saveNativeExport(bytes,name,chooseExportFile,()=>requireOwner(source));}finally{exporting=false;}
    });
    await context.exposeBinding('__acbClaimRecoveryDraft',async(source,scope,preferred)=>{await requireOwner(source);return recoveryClaims.claim(source.page,scope,drafts.read(),preferred);});
    await context.exposeBinding('__acbClaimBackgroundDraft',async(source,scope,preferred)=>{await requireOwner(source);return backgroundClaims.claim(source.page,scope,drafts.read(),preferred);});
    const decisionClaims=new Map(),pageDecisionScopes=new WeakMap();
    await context.exposeBinding('__acbClaimDecisionDraft',async(source,scope,preferred)=>{
      await requireOwner(source);if(typeof scope!=='string'||!/^acb:draft:v1:conversation:[a-f0-9-]{36}:[a-f0-9-]{36}:(?:none|[a-f0-9-]{36}):decision$/.test(scope))throw Error('INVALID_DRAFT');
      const page=source.page;let scopes=pageDecisionScopes.get(page);if(!scopes){scopes=new Map();pageDecisionScopes.set(page,scopes);page.once('close',()=>{for(const key of scopes.values())if(decisionClaims.get(key)===page)decisionClaims.delete(key);});}
      const saved=drafts.read(),matches=Object.keys(saved).filter(k=>k.startsWith(scope+':')&&/^[a-f0-9-]{36}$/.test(k.slice(scope.length+1)));let key=scopes.get(scope);
      if(preferred!==undefined){if(typeof preferred!=='string'||!matches.includes(preferred))throw Error('INVALID_DRAFT');if(decisionClaims.has(preferred)&&decisionClaims.get(preferred)!==page)throw Error('DRAFT_IN_USE');if(key&&key!==preferred)decisionClaims.delete(key);key=preferred;}
      key??=matches.find(k=>!decisionClaims.has(k))??scope+':'+randomUUID();scopes.set(scope,key);decisionClaims.set(key,page);
      return {key,raw:saved[key]??saved[scope]??null,alternatives:matches.filter(k=>k!==key).map(k=>({key:k,available:!decisionClaims.has(k)}))};
    });
    await context.exposeBinding('__acbReadDrafts' ,async source=>{await requireOwner(source);return {owner,drafts:drafts.read()};});
    await context.exposeBinding('__acbPersistDraft',async(source,key,value)=>{
      await requireOwner(source);
      if(source.page.isClosed())throw Error('INVALID_DRAFT_ORIGIN');
      backgroundClaims.assertWrite(source.page,key);recoveryClaims.assertWrite(source.page,key);
      if(/:decision:[a-f0-9-]{36}$/.test(key)&&decisionClaims.get(key)!==source.page)throw Error('DRAFT_IN_USE');
      if(!draftPages.has(source.page)){draftPages.add(source.page);source.page.once('close',()=>pendingClaims.release(source.page));}pendingClaims.check(source.page,key,value,drafts.read());
      drafts.set(key,value);
    });
    await context.exposeBinding('__acbClearDrafts',async source=>{requireOrigin(source);drafts.clear();});
    await context.exposeBinding('__acbOpenCodexLogin',async source=>{await requireOwner(source);if(process.platform!=='win32')throw new Error('CAPABILITY_UNAVAILABLE');await new Promise((resolve,reject)=>execFile(join(process.env.SystemRoot??'C:\\Windows','System32','rundll32.exe'),['url.dll,FileProtocolHandler','https://auth.openai.com/codex/device'],{windowsHide:true},error=>error?reject(new Error('EXTERNAL_BROWSER_UNAVAILABLE')):resolve()));});
    const page=context.pages()[0]??await context.newPage();
    await page.goto(runtime.origin);
    return {context,page,profile,recoveredWorkspaces};
  }catch(error){await context.close();throw error;}
}
