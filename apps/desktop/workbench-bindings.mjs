import {openOriginalSession} from './session-launch.mjs';
import {createHash,createHmac,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {resolve,join} from 'node:path';
import {execFile} from 'node:child_process';
import {createDraftFile} from './drafts.mjs';
import {createPendingDraftClaims} from './pending-draft-claims.mjs';
import {createBackgroundClaims} from './background-claims.mjs';
import {saveNativeExport} from './export-file.mjs';
import {createNativeBackupBinding} from './backup.mjs';
export async function registerWorkbenchBindings(runtime,{context,dataDirectory,owner=runtime.ownerId,openRecovery,chooseExportFile,chooseBackupFile}){
 const alive=()=>runtime.child.exitCode===null&&runtime.child.signalCode===null;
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
    await context.exposeBinding('__witchupOpenSession',async(source,input)=>{await requireOwner(source);return openOriginalSession({...input,check:()=>requireOwner(source)});});
    const backupRequest=async input=>{const cookies=await context.cookies(runtime.origin),session=cookies.find(cookie=>cookie.name==='session')?.value;if(!session)throw Error('DRAFT_SESSION_EXPIRED');return runtime.backup(input,{ownerSessionHash:createHash('sha256').update(session).digest('hex')});};
    const nativeBackup=createNativeBackupBinding({requireOwner,request:backupRequest,choose:chooseBackupFile});
    await context.exposeBinding('__acbBackup',nativeBackup);
    const recoveredWorkspaces=new Map();
    context.once('close',()=>{for(const child of recoveredWorkspaces.values()){void child.workbench.context.close().catch(()=>{}).finally(()=>child.runtime.stop());}});
    await context.exposeBinding('__acbOpenRecoveredWorkspace',async(source,folder)=>{
      await requireOwner(source);if(typeof folder!=='string'||!/^recovered-[a-f0-9-]{36}$/.test(folder))throw Error('INVALID_BACKUP_OPERATION');
      const results=await backupRequest({action:'list'});if(!results.recoveries.some(r=>r.folder===folder))throw Error('INVALID_BACKUP_RECORD');if(recoveredWorkspaces.has(folder)){await recoveredWorkspaces.get(folder).workbench.page.bringToFront();return {opened:true};}
      const recoveredDirectory=join(resolve(dataDirectory),folder),opened=await openRecovery(recoveredDirectory),childRuntime=opened.runtime,childWorkbench=opened.workbench;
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
 return {recoveredWorkspaces};
}
