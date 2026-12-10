import {request} from './protocol.ts';
import {acquireNativeFileLease} from '@witchup/native-runtime/lease';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,lstatSync,readFileSync,writeFileSync,renameSync,unlinkSync,existsSync,realpathSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {bindAt,identityAt,resolveBridge,type Identity} from './bridge.ts';

type Saved = {credential:string;identity?:Identity;agent_id?:string;version?:number};
export type ProfileOptions = {
  directory:string;
  dataDirectory:string;
  resolveBridge?:(directory:string)=>URL;
  identityAt?:(origin:URL,credential:string)=>Promise<Identity>;
  protect?:(input:Buffer,decode:boolean)=>Buffer;
  sessionKey?:string;
  projectId?:string;
  target?:{kind:'ticket'|'execution';id:string};
  native?:{nativeSessionId:string;cwd:string};
  allowOffline?:boolean;
};

export function protect(input:Buffer, decode:boolean):Buffer {
  if(process.platform!=='win32')throw Error('OS_SECRET_STORE_UNAVAILABLE');
  const method = decode?'Unprotect':'Protect';
  const script = `Add-Type -AssemblyName System.Security; $ErrorActionPreference='Stop'; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::${method}($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))`;
  try {
    const output = execFileSync(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{input:input.toString('base64'),encoding:'utf8',windowsHide:true,timeout:15000,stdio:['pipe','pipe','pipe']});
    return Buffer.from(output.trim(),'base64');
  } catch { throw Error('OS_SECRET_STORE_UNAVAILABLE'); }
}

function profileDirectory(root:string, name:string):string {
  if(!/^[a-z][a-z0-9-]{0,63}$/.test(name)||/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(name))throw Error('INVALID_PROFILE');
  const base=resolve(root);
  mkdirSync(base,{recursive:true,mode:0o700});
  if(lstatSync(base).isSymbolicLink()||realpathSync.native(base).toLowerCase()!==base.toLowerCase())throw Error('UNSAFE_PROFILE_DIRECTORY');
  const directory=join(base,name);
  mkdirSync(directory,{recursive:true,mode:0o700});
  if(lstatSync(directory).isSymbolicLink()||realpathSync.native(directory).toLowerCase()!==directory.toLowerCase())throw Error('UNSAFE_PROFILE_DIRECTORY');
  return directory;
}

export type ProfileAccess = {identity:Identity;origin:URL;credential:string;directory:string;crypt:(input:Buffer,decode:boolean)=>Buffer;offline?:boolean;queueReports?:boolean};
// Native foreground commands and the background outbox share the same OS lease.
// Wait for brief ownership changes without retrying the command or removing a lock.
async function acquireSessionLease(options:ProfileOptions,directory:string){
  const deadline=Date.now()+(options.native?15000:0);
  for(;;){try{return await acquireNativeFileLease(directory,'profile.lock','PROFILE_BUSY');}
    catch(error){if(!(error instanceof Error)||error.message!=='PROFILE_BUSY'||Date.now()>=deadline)throw error;await new Promise(resolve=>setTimeout(resolve,100));}}
}

export function useProfile(options:ProfileOptions,name:string,credential?:string):Promise<Identity>;
export function useProfile<T>(options:ProfileOptions,name:string,credential:string|undefined,action:(access:ProfileAccess)=>Promise<T>):Promise<T>;
export async function useProfile<T>(options:ProfileOptions, name:string, credential?:string, action?:(access:ProfileAccess)=>Promise<T>):Promise<Identity|T> {
  const directory = profileDirectory(options.directory,name);
  const file=join(directory,'credential.dpapi'),crypt=options.protect??protect;
  // Saved AI authorizations are atomically replaced and read-only during ordinary calls.
  // They need no global writer lease; only each conversation's command state does.
  let snapshot:Saved|undefined;
  if(credential===undefined){try{snapshot=JSON.parse(crypt(readFileSync(file),true).toString('utf8')) as Saved;}catch{}}
  const sharedAi=snapshot?.credential?.startsWith('acb_');
  const lease=sharedAi?null:await acquireNativeFileLease(directory,'profile.lock','PROFILE_BUSY');
  let released=false;
  try {
    let previous:Saved|undefined;
    if(credential===undefined) {
      try { previous=sharedAi?snapshot:JSON.parse(crypt(readFileSync(file),true).toString('utf8')) as Saved; }
      catch { throw Error('LOGIN_REQUIRED'); }
      if(!previous)throw Error('LOGIN_REQUIRED');
      credential=previous.credential;
    }
    if(!/^ac[bs]_[a-f0-9]{64}$/.test(credential))throw Error('INVALID_CREDENTIAL');
    const origin=(options.resolveBridge??resolveBridge)(options.dataDirectory);
    if(credential.startsWith('acb_')){
      const sessionKey=options.sessionKey??'profile-default';
      const resolved=options.projectId?{project_id:options.projectId}:options.target?await request({origin,credential},'GET','/local/agent/resolve-target?kind='+options.target.kind+'&id='+encodeURIComponent(options.target.id)):undefined;
      const sessionCredential=await bindAt(origin,credential,sessionKey,resolved?.project_id,options.native);
      const identity=await (options.identityAt??identityAt)(origin,sessionCredential);
      if(previous&&(previous.identity?.agent.id??previous.agent_id)!==identity.agent.id)throw Error('PROFILE_IDENTITY_CHANGED');
      if(!previous){
        const temporary=join(directory,randomUUID()+'.tmp');
        writeFileSync(temporary,crypt(Buffer.from(JSON.stringify({credential,identity})),false),{flag:'wx',mode:0o600});
        try{renameSync(temporary,file);}finally{if(existsSync(temporary))unlinkSync(temporary);}
      }
      const sessionDirectory=profileDirectory(join(directory,'sessions'),'s-'+createHash('sha256').update(JSON.stringify([identity.project.id,identity.session.id])).digest('hex').slice(0,60));
      if(options.native){
        const cacheDir=profileDirectory(directory,'bindings'),cacheFile=join(cacheDir,'b-'+createHash('sha256').update(sessionKey).digest('hex')+'-p-'+identity.project.id.replaceAll('-','')+'.dpapi');
        const cached={version:2,sessionKey,native:options.native,projects:{[identity.project.id]:{identity,credential:sessionCredential,directory:sessionDirectory,origin:origin.origin}}},tmp=cacheFile+'.'+randomUUID()+'.tmp';
        try{writeFileSync(tmp,crypt(Buffer.from(JSON.stringify(cached)),false),{flag:'wx',mode:0o600});renameSync(tmp,cacheFile);}finally{if(existsSync(tmp))unlinkSync(tmp);}
      }
      // Separate native leases and state for each conversation; one AI profile can serve concurrent sessions.
      await lease?.close();released=true;
      if(!action)return identity;
      const sessionLease=await acquireSessionLease(options,sessionDirectory);
      try{return await action({identity,origin,credential:sessionCredential,directory:sessionDirectory,crypt,queueReports:options.allowOffline===true});}
      finally{await sessionLease.close();}
    }
    const identity=await (options.identityAt??identityAt)(origin,credential);
    if(previous&&!previous.identity)throw Error('INVALID_PROFILE');
    if(previous&&previous.identity&&(previous.identity.session.id!==identity.session.id||previous.identity.project.id!==identity.project.id||(previous.identity?.agent.id??previous.agent_id)!==identity.agent.id))throw Error('PROFILE_IDENTITY_CHANGED');
    if(!previous&&existsSync(file)) {
      const old=JSON.parse(crypt(readFileSync(file),true).toString('utf8')) as Saved;
      const stateFile=join(directory,'state.dpapi');
      if(old.identity&&old.identity.agent.id===identity.agent.id&&old.identity.project.id===identity.project.id&&old.identity.session.id===identity.session.id&&existsSync(stateFile)) {
        const state=JSON.parse(crypt(readFileSync(stateFile),true).toString('utf8')) as {principal:string};
        if(state.principal===createHash('sha256').update(old.credential).digest('hex')) {
          state.principal=profilePrincipal(identity);
          const temporary=join(directory,randomUUID()+'.tmp');
          writeFileSync(temporary,crypt(Buffer.from(JSON.stringify(state)),false),{flag:'wx',mode:0o600});
          try {renameSync(temporary,stateFile);} finally {if(existsSync(temporary))unlinkSync(temporary);}
        }
      }
    }
    if(!previous) {
      const encrypted=crypt(Buffer.from(JSON.stringify({credential,identity})),false);
      const temporary=join(directory,randomUUID()+'.tmp');
      writeFileSync(temporary,encrypted,{flag:'wx',mode:0o600});
      try { renameSync(temporary,file); }
      finally { if(existsSync(temporary))unlinkSync(temporary); }
    }
    return action?await action({identity,origin,credential,directory,crypt}):identity;
  } catch(error){
    const transient=error instanceof Error&&(['BRIDGE_NOT_RUNNING','SERVICE_EXPLICITLY_STOPPED'].includes(error.message)||'status' in error&&typeof error.status==='number'&&(error.status===0||error.status>=500));
    if(options.allowOffline&&options.native&&action&&credential?.startsWith('acb_')&&transient){for(const binding of knownBindings(options,name)){if(binding.sessionKey!==options.sessionKey)continue;const stateFile=join(binding.directory,'state.dpapi');if(!existsSync(stateFile))continue;const state=JSON.parse(crypt(readFileSync(stateFile),true).toString('utf8'));const found=Object.entries(state.tickets??{}).some(([id,ticket]:[string,any])=>options.target?.kind==='execution'?ticket.execution===options.target.id:id===options.target?.id&&ticket.execution);if(!found)continue;const offlineLease=await acquireSessionLease(options,binding.directory);try{return await action({...binding,origin:new URL(binding.origin),crypt,offline:true});}finally{await offlineLease.close();}}}
    throw error;
  } finally { if(!released)await lease?.close(); }
}

export function profilePrincipal(identity:Identity):string {
  return createHash('sha256').update(JSON.stringify([identity.agent.id,identity.project.id,identity.session.id])).digest('hex');
}

export function authorizationFingerprint(options:ProfileOptions,name:string){const crypt=options.protect??protect,saved=JSON.parse(crypt(readFileSync(join(profileDirectory(options.directory,name),'credential.dpapi')),true).toString('utf8'));return createHash('sha256').update(String(saved.credential)).digest('hex');}
export async function readGlobalProfile(options:ProfileOptions,name:string,path:string){
 const directory=profileDirectory(options.directory,name),crypt=options.protect??protect;let saved:Saved;try{saved=JSON.parse(crypt(readFileSync(join(directory,'credential.dpapi')),true).toString('utf8'));}catch{throw Error('LOGIN_REQUIRED');}
 if(!/^acb_[a-f0-9]{64}$/.test(saved.credential))throw Error('GLOBAL_CONNECTION_REQUIRED');const origin=(options.resolveBridge??resolveBridge)(options.dataDirectory);const access={credential:saved.credential,origin};
 if(!path.startsWith('/projects?'))return request(access,'GET',path);
 const collection:any[]=[],seen=new Set<string>();let next=path;
 for(;;){const result=await request(access,'GET',next,undefined,undefined,undefined,{envelope:true});if(!Array.isArray(result.data))throw Error('INVALID_PROJECT_LIST');collection.push(...result.data);if(!result.page?.has_more)return collection;const cursor=result.page.next_cursor;if(typeof cursor!=='string'||seen.has(cursor))throw Error('INVALID_PROJECT_CURSOR');seen.add(cursor);const url=new URL(path,'http://localhost');url.searchParams.set('cursor',cursor);next=url.pathname+url.search;}

}

export function knownBindings(options:ProfileOptions,name:string):{sessionKey:string;native:{nativeSessionId:string;cwd:string};projectId:string;identity:Identity;credential:string;directory:string;origin:string}[]{
 const root=join(options.directory,name,'bindings');if(!existsSync(root))return [];const crypt=options.protect??protect,result=new Map<string,{version:number;binding:any}>();
 for(const file of readdirSync(root)){if(!/^b-[a-f0-9]{64}(?:-p-[a-f0-9]{32})?\.dpapi$/.test(file))continue;const cached=JSON.parse(crypt(readFileSync(join(root,file)),true).toString('utf8'));for(const [projectId,binding] of Object.entries(cached.projects??{})){const key=cached.sessionKey+':'+projectId,version=cached.version??1;if((result.get(key)?.version??0)>version)continue;result.set(key,{version,binding:{...(binding as object),projectId,sessionKey:cached.sessionKey,native:cached.native}});}}
 return [...result.values()].map(row=>row.binding);
}
