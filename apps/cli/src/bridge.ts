import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

export type Bridge = {protocol:string;origin:string;pid:number;started_at:string};

export function resolveBridge(directory:string):URL {
  try {
    const bridge = JSON.parse(readFileSync(join(directory,'bridge.json'),'utf8')) as Bridge;
    const url = new URL(bridge.origin);
    if(bridge.protocol!=='acb-local/1'||!/^http:\/\/127\.0\.0\.1:[1-9][0-9]*$/.test(bridge.origin)||!url.port||!Number.isSafeInteger(bridge.pid)||bridge.pid<=0||!Number.isFinite(Date.parse(bridge.started_at)))throw Error();
    if(process.platform!=='win32')throw Error();
    const script = `$ErrorActionPreference='Stop'; $b=([Console]::In.ReadToEnd()|ConvertFrom-Json); $p=Get-Process -Id $b.pid; if([Math]::Abs(($p.StartTime.ToUniversalTime()-[DateTime]::Parse($b.started_at).ToUniversalTime()).TotalSeconds) -gt 1){throw 'STALE'}; $connections=@(Get-NetTCPConnection -State Listen -LocalPort $b.port -ErrorAction Stop|Where-Object {$_.OwningProcess -eq $b.pid -and $_.LocalAddress -eq '127.0.0.1'}); if($connections.Count -eq 0){throw 'STALE'}`;
    execFileSync(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{input:JSON.stringify({...bridge,port:Number(url.port)}),windowsHide:true,stdio:['pipe','pipe','pipe'],timeout:10000});
    return url;
  } catch { throw Error('BRIDGE_NOT_RUNNING'); }
}

export async function identityAt(origin:URL, credential:string,transport:{fetch?:typeof fetch;sleep?:(ms:number)=>Promise<void>}={}):Promise<Identity> {
  let response:Response;
  try {
    const send=()=> (transport.fetch??fetch)(new URL('/api/v1/local/agent/whoami',origin),{headers:{authorization:'Bearer '+credential,origin:origin.origin},redirect:'error',signal:AbortSignal.timeout(10000)});
    response=await send();
    if(response.status===429){
      const seconds=Number(response.headers.get('retry-after')??'60');
      await response.body?.cancel();
      await (transport.sleep??(ms=>new Promise(resolve=>setTimeout(resolve,ms))))(Number.isFinite(seconds)&&seconds>=0?seconds*1000:60000);
      response=await send();
    }
  } catch { throw Error('BRIDGE_NOT_RUNNING'); }
  if(!response.ok)throw new IdentityError(response.status);
  const identity = (await response.json() as {data:Identity}).data;
  if(identity?.contract_version!=='0.14')throw Error('CONTRACT_VERSION_MISMATCH');
  if(!identity.agent?.id||!identity.project?.id||!identity.session?.id||!Array.isArray(identity.scopes)||!Number.isFinite(Date.parse(identity.credential?.expires_at)))throw Error('INVALID_IDENTITY');
  return identity;
}

export class IdentityError extends Error {
  status:number;
  constructor(status:number,code?:string) { super(code&&/^[A-Z_]{1,80}$/.test(code)?code:status===401?'TOKEN_REVOKED':status===403?'FORBIDDEN':'IDENTITY_UNAVAILABLE');this.status=status; }
}

export async function bindAt(origin:URL,credential:string,sessionKey:string,projectId?:string,native?:{nativeSessionId:string;cwd:string}):Promise<string>{
  let response:Response;
  try{
    response=await fetch(new URL('/api/v1/local/agent/bind',origin),{method:'POST',headers:{authorization:'Bearer '+credential,origin:origin.origin,'content-type':'application/json'},body:JSON.stringify({session_key:sessionKey,...(projectId?{project_id:projectId}:{}),...(native?{native_session_id:native.nativeSessionId,cwd:native.cwd}:{})}),redirect:'error',signal:AbortSignal.timeout(10000)});
  }catch{throw Error('BRIDGE_NOT_RUNNING');}
  const result=await response.json() as {data?:{token_secret?:string};error?:{code?:string}};
  if(!response.ok)throw new IdentityError(response.status,result.error?.code);
  if(!/^acs_[a-f0-9]{64}$/.test(result.data?.token_secret??''))throw Error('INVALID_CREDENTIAL');
  return result.data!.token_secret!;
}

/** Use native conversation identity when supplied; otherwise use the saved profile's default binding. */
export function localSessionKey(env:NodeJS.ProcessEnv):string{
  for(const name of ['WITCHUP_SESSION_ID','CODEX_THREAD_ID','CLAUDE_CODE_SESSION_ID','GEMINI_SESSION_ID','DSH_SESSION_ID']){
    if(env[name]?.trim())return name==='WITCHUP_SESSION_ID'?env[name]!:name+':'+env[name];
  }
  return 'profile-default';
}
export type Identity = {
  contract_version:string;
  agent:{id:string;name:string};
  project:{id:string;key:string;name:string};
  session:{id:string;binding_mode:string;capabilities:Record<string,unknown>};
  scopes:string[];
  workspace_scopes?:string[];
  credential:{expires_at:string};
};

export function codexSessionContext(env:NodeJS.ProcessEnv,cwd:string){
 const id=env.CODEX_THREAD_ID?.trim();if(!id||!/^[-a-zA-Z0-9_]{1,200}$/.test(id))throw Error('CODEX_SESSION_REQUIRED');return {sessionKey:'CODEX_THREAD_ID:'+id,nativeSessionId:id,cwd};
}
