import {randomUUID} from 'node:crypto';
import {createScopeFixture,tomlValue} from './scope-fixture.ts';
import {createScopePolicy,probeNativeScope} from './policy.ts';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {isAbsolute,join,dirname} from 'node:path';
import {secureDataDirectory} from '../secrets.ts';
import {acquireCodexLease,type CodexLease} from './lease.ts';
import {createCodexTransport,type CodexTransport,type ProviderRequest,type ProviderNotification} from './transport.ts';
const execute=promisify(execFile);
const inherited=new Set(['path','systemroot','windir','comspec','pathext','temp','tmp','userprofile','homedrive','homepath','appdata','localappdata','programfiles','programfiles(x86)','programdata','systemdrive','number_of_processors','processor_architecture']);
/** All other environment values, especially credentials/desktop Core/config overrides, are excluded. */
export function codexEnvironment(home:string,source:NodeJS.ProcessEnv=process.env){const env:NodeJS.ProcessEnv={};for(const [key,value] of Object.entries(source))if(inherited.has(key.toLowerCase())&&value!==undefined)env[key]=value;env.CODEX_HOME=home;return env;}
/** Pinned optional package, never PATH/global latest or an arbitrary browser-supplied path. */
export function codexExecutable(dataDirectory:string,configured?:string){if(configured)return configured;if(process.platform==='win32'&&process.arch==='x64')try{const manifest=createRequire(import.meta.url).resolve('@openai/codex-win32-x64/package.json'),binary=join(dirname(manifest),'vendor','x86_64-pc-windows-msvc','bin','codex.exe');if(existsSync(binary))return binary;}catch{}return join(dataDirectory,'providers','codex','0.172.0','codex.exe');}
type Options={binary:string;dataDirectory:string;onRequest:(request:ProviderRequest)=>void;onNotification:(notification:ProviderNotification)=>void;onDisconnect:(code:string)=>void};
/** Construction is native-only. No browser field can supply an executable or environment. */
export function createNativeCodexBroker(options:Options){
 if(!isAbsolute(options.binary))throw new Error('CAPABILITY_UNAVAILABLE');const home=join(options.dataDirectory,'codex-home');const scopes=new Map<string,ReturnType<typeof createScopePolicy>>();let verifiedConnection:string|null=null;let scopeFixture:Awaited<ReturnType<typeof createScopeFixture>>|undefined;let shutdown:Promise<void>|undefined;let transport:CodexTransport|undefined,lease:CodexLease|undefined,starting:Promise<CodexTransport>|undefined,stopping=false;
 async function start():Promise<CodexTransport>{if(stopping)throw new Error('PROVIDER_DISCONNECTED');if(transport?.connected)return transport;if(starting)return starting;if(shutdown){await shutdown;shutdown=undefined;return start();}starting=(async()=>{
  secureDataDirectory(home);const env=codexEnvironment(home);let version:string;try{const result=await execute(options.binary,['--version'],{env,windowsHide:true,timeout:10000,maxBuffer:16384});version=result.stdout.trim();}catch{throw new Error('CAPABILITY_UNAVAILABLE');}if(version!=='codex-cli 0.172.0')throw new Error('UNVERIFIED_PROVIDER_VERSION');
  const acquired=await acquireCodexLease(home);lease=acquired;let fixture:Awaited<ReturnType<typeof createScopeFixture>>|undefined;let connection:CodexTransport|undefined;try{
   fixture=await createScopeFixture(options.dataDirectory);scopeFixture=fixture;const ownedFixture=fixture;const child=spawn(options.binary,['app-server','--listen','stdio://','--config','thread_unload_delay_secs=0','--enable','default_mode_request_user_input','--config','cli_auth_credentials_store="file"','--config','windows.sandbox="mxc"','--config','permissions='+tomlValue(fixture.permissions),'--config','default_permissions='+JSON.stringify(fixture.context.guardId),'--config','approval_policy="on-request"'],{cwd:home,env,stdio:['pipe','pipe','pipe'],windowsHide:true});
   const exited=new Promise<void>(resolve=>{child.once('exit',()=>resolve());child.once('error',()=>resolve());});let ending:Promise<void>|undefined;const end=()=>ending??=(async()=>{child.stdin.end();let timer:ReturnType<typeof setTimeout>|undefined;try{await Promise.race([exited,new Promise<void>(resolve=>{timer=setTimeout(resolve,3000);})]);}finally{clearTimeout(timer);}if(child.exitCode===null&&child.signalCode===null&&child.pid){try{await execute('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:10000});}catch{}await exited;}await exited;child.stdin.destroy();child.stdout.destroy();child.stderr.destroy();await acquired.close();await ownedFixture.cleanup();})();
   connection=createCodexTransport(child,{onRequest:options.onRequest,onNotification:options.onNotification,onDisconnect:code=>{if(transport===connection)transport=undefined;scopes.clear();verifiedConnection=null;shutdown=end();options.onDisconnect(code);}});transport=connection;
   acquired.closed.then(()=>{if(connection?.connected)connection.close();});await connection.call('initialize',{clientInfo:{name:'ai_collaboration_board',version:'0.1.0'},capabilities:{experimentalApi:true}});connection.notify('initialized');return connection;
  }catch(error){connection?.close();if(connection)await shutdown;await acquired.close();if(!connection)await fixture?.cleanup();if(lease===acquired)lease=undefined;throw error;}
 })();try{return await starting;}finally{starting=undefined;}}
 async function workspacePolicy(root:string,access:'read'|'read_write',toolRoot?:string){
  const connection=await start();if(verifiedConnection!==connection.connectionId){
   const readiness=await connection.call('windowsSandbox/readiness');if(!scopeFixture)throw Error('DIRECTORY_SCOPE_UNVERIFIED');
   const proof=await probeNativeScope(connection,scopeFixture.context,readiness?.status);
   if(proof.state!=='verified')throw Error(proof.reason??'DIRECTORY_SCOPE_UNVERIFIED');verifiedConnection=connection.connectionId;
  }
  const key=root.toLowerCase()+'|'+access+'|'+(toolRoot??'').toLowerCase();let policy=scopes.get(key);if(!policy){policy=createScopePolicy(root,access,options.dataDirectory,'acb_workspace_'+randomUUID().replaceAll('-',''),undefined,toolRoot);scopes.set(key,policy);}return policy;
 }
 return {home,version:'0.172.0',start,workspacePolicy,hasScope:(root:string,access:string)=>!!transport?.connected&&verifiedConnection===transport.connectionId&&[...scopes.keys()].some(key=>key.startsWith(root.toLowerCase()+'|'+access+'|')),get connected(){return !!transport?.connected;},async authState(){const connection=await start(),response=await connection.call('account/read',{refreshToken:false});return response.account?'authenticated' as const:response.requiresOpenaiAuth?'auth_required' as const:'unknown' as const;},async close(){stopping=true;try{await starting;}catch{}transport?.close();await shutdown;await lease?.close();transport=undefined;lease=undefined;}};
}
export type NativeCodexBroker=ReturnType<typeof createNativeCodexBroker>;
