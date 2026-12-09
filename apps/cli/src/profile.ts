import {request} from './protocol.ts';
import {acquireNativeFileLease} from '@witchup/native-runtime/lease';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,lstatSync,readFileSync,writeFileSync,renameSync,unlinkSync,existsSync,realpathSync} from 'node:fs';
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

export type ProfileAccess = {identity:Identity;origin:URL;credential:string;directory:string;crypt:(input:Buffer,decode:boolean)=>Buffer};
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
      // Separate native leases and state for each conversation; one AI profile can serve concurrent sessions.
      await lease?.close();released=true;
      if(!action)return identity;
      const sessionLease=await acquireNativeFileLease(sessionDirectory,'profile.lock','PROFILE_BUSY');
      try{return await action({identity,origin,credential:sessionCredential,directory:sessionDirectory,crypt});}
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
  } finally { if(!released)await lease?.close(); }
}

export function profilePrincipal(identity:Identity):string {
  return createHash('sha256').update(JSON.stringify([identity.agent.id,identity.project.id,identity.session.id])).digest('hex');
}

export async function readGlobalProfile(options:ProfileOptions,name:string,path:string){
 const directory=profileDirectory(options.directory,name),crypt=options.protect??protect;let saved:Saved;try{saved=JSON.parse(crypt(readFileSync(join(directory,'credential.dpapi')),true).toString('utf8'));}catch{throw Error('LOGIN_REQUIRED');}
 if(!/^acb_[a-f0-9]{64}$/.test(saved.credential))throw Error('GLOBAL_CONNECTION_REQUIRED');const origin=(options.resolveBridge??resolveBridge)(options.dataDirectory);return request({credential:saved.credential,origin},'GET',path);
}
