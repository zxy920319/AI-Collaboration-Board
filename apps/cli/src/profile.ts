import {acquireNativeFileLease} from '@collaboration/native-runtime/lease';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,lstatSync,readFileSync,writeFileSync,renameSync,unlinkSync,existsSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {identityAt,resolveBridge,type Identity} from './bridge.ts';

type Saved = {credential:string;identity:Identity};
export type ProfileOptions = {
  directory:string;
  dataDirectory:string;
  resolveBridge?:(directory:string)=>URL;
  identityAt?:(origin:URL,credential:string)=>Promise<Identity>;
  protect?:(input:Buffer,decode:boolean)=>Buffer;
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
  const lease=await acquireNativeFileLease(directory,'profile.lock','PROFILE_BUSY');
  try {
    const file=join(directory,'credential.dpapi');
    const crypt=options.protect??protect;
    let previous:Saved|undefined;
    if(credential===undefined) {
      try { previous=JSON.parse(crypt(readFileSync(file),true).toString('utf8')) as Saved; }
      catch { throw Error('LOGIN_REQUIRED'); }
      credential=previous.credential;
    }
    if(!/^acs_[a-f0-9]{64}$/.test(credential))throw Error('SESSION_CREDENTIAL_REQUIRED');
    const origin=(options.resolveBridge??resolveBridge)(options.dataDirectory);
    const identity=await (options.identityAt??identityAt)(origin,credential);
    if(previous&&(previous.identity.session.id!==identity.session.id||previous.identity.project.id!==identity.project.id||previous.identity.agent.id!==identity.agent.id))throw Error('PROFILE_IDENTITY_CHANGED');
    if(!previous&&existsSync(file)) {
      const old=JSON.parse(crypt(readFileSync(file),true).toString('utf8')) as Saved;
      const stateFile=join(directory,'state.dpapi');
      if(old.identity.agent.id===identity.agent.id&&old.identity.project.id===identity.project.id&&old.identity.session.id===identity.session.id&&existsSync(stateFile)) {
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
  } finally { await lease.close(); }
}

export function profilePrincipal(identity:Identity):string {
  return createHash('sha256').update(JSON.stringify([identity.agent.id,identity.project.id,identity.session.id])).digest('hex');
}
