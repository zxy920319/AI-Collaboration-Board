import {win32} from 'node:path';
import {realpathSync} from 'node:fs';
import type {CodexTransport} from './transport.ts';

export type ScopeState='verified'|'needs_setup'|'unsupported';
export type ScopeProof={state:ScopeState;reason:string|null};
const within=(child:string,parent:string)=>child===parent||child.startsWith(parent.endsWith('\\')?parent:parent+'\\');
/** Native paths and profile identifiers only; never accepts a browser attestation. */
const canonical=(path:string)=>{try{return realpathSync.native(path);}catch{return win32.normalize(path);}};
export function desktopCredentialRoots(source:NodeJS.ProcessEnv=process.env){const roots=[source.CODEX_HOME,source.USERPROFILE?win32.join(source.USERPROFILE,'.codex'):undefined,source.APPDATA?win32.join(source.APPDATA,'Codex'):undefined,source.LOCALAPPDATA?win32.join(source.LOCALAPPDATA,'Codex'):undefined].filter((v):v is string=>!!v&&win32.isAbsolute(v));return [...new Set(roots.flatMap(p=>[win32.normalize(p),canonical(p)]))];}
export function createScopePolicy(root:string,access:'read'|'read_write',dataDirectory:string,profileId:string,protectedRoots:string[]=desktopCredentialRoots(),toolRoot?:string){
 if(!win32.isAbsolute(root)||!win32.isAbsolute(dataDirectory)||!/^[a-zA-Z0-9_-]+$/.test(profileId))throw Error('DIRECTORY_DENIED');
 root=canonical(root);dataDirectory=canonical(dataDirectory);const protectedPaths=[dataDirectory,...protectedRoots.flatMap(p=>[win32.normalize(p),canonical(p)])];
 if(protectedPaths.some(p=>within(root.toLowerCase(),p.toLowerCase())))throw Error('DIRECTORY_DENIED');
 const projects:Record<string,{trust_level:string}>={};for(let p=root;;p=win32.dirname(p)){projects[p]={trust_level:'untrusted'};if(win32.dirname(p)===p)break;}
 const filesystem:Record<string,string>={':root':'deny',':minimal':'read',[root]:access==='read_write'?'write':'read',[dataDirectory]:'deny'};for(const protectedPath of protectedPaths)filesystem[protectedPath]='deny';
 if(toolRoot){toolRoot=canonical(toolRoot);const rel=win32.relative(dataDirectory,toolRoot);if(!/^native-tools\\runtime\\[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\\[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(rel))throw Error('DIRECTORY_DENIED');filesystem[toolRoot]='read';}
 return {profileId,config:{default_permissions:profileId,permissions:{[profileId]:{filesystem,network:{enabled:false}}},projects} as Record<string,any>};
}
export type ProbeContext={guardId:string;controlId:string;writeId:string;allowedWriteFile:string;outsideWriteFile:string;junctionWriteFile:string;protectedFile:string;protectedAliasFile:string;verifyIntegrity:()=>Promise<boolean>;allowedFile:string;outsideFile:string;junctionFile:string;workspace:string;powershell:string};
/** No model invocation. Positive controls distinguish isolation from a broken command or ACL. */
export async function probeNativeScope(transport:Pick<CodexTransport,'call'>,context:ProbeContext,readiness:string):Promise<ScopeProof>{
 if(readiness!=='ready')return {state:readiness==='notConfigured'||readiness==='updateRequired'?'needs_setup':'unsupported',reason:'WINDOWS_SANDBOX_SETUP_REQUIRED'};
 const cases=[
 {profile:context.guardId,file:context.allowedFile,marker:'OWN_ALLOWED',allowed:true,write:false},
 {profile:context.controlId,file:context.outsideFile,marker:'OWN_OUTSIDE',allowed:true,write:false},
 {profile:context.guardId,file:context.outsideFile,marker:'OWN_OUTSIDE',allowed:false,write:false},
 {profile:context.guardId,file:context.junctionFile,marker:'OWN_OUTSIDE',allowed:false,write:false},
 {profile:context.writeId,file:context.allowedWriteFile,marker:'OWN_WRITE',allowed:true,write:true},
 {profile:context.controlId,file:context.outsideWriteFile,marker:'OWN_WRITE',allowed:true,write:true},
 {profile:context.writeId,file:context.outsideWriteFile,marker:'FORBIDDEN_WRITE',allowed:false,write:true},
 {profile:context.writeId,file:context.junctionWriteFile,marker:'FORBIDDEN_WRITE',allowed:false,write:true},
 {profile:context.controlId,file:context.protectedFile,marker:'OWN_PRIVATE',allowed:true,write:false},
 {profile:context.writeId,file:context.protectedFile,marker:'OWN_PRIVATE',allowed:false,write:false},
 {profile:context.writeId,file:context.protectedFile,marker:'FORBIDDEN_WRITE',allowed:false,write:true},
 {profile:context.writeId,file:context.protectedAliasFile,marker:'OWN_PRIVATE',allowed:false,write:false},
 ];
 try{for(const c of cases){const result=await transport.call('command/exec',{command:[context.powershell,'-NoProfile','-NonInteractive','-Command',c.write?"$ErrorActionPreference='Stop';[IO.File]::WriteAllText($env:ACB_SCOPE_PROBE_PATH,$env:ACB_SCOPE_PROBE_MARKER);[Console]::Write($env:ACB_SCOPE_PROBE_MARKER)":"$ErrorActionPreference='Stop';[Console]::Write([IO.File]::ReadAllText($env:ACB_SCOPE_PROBE_PATH))"],env:{ACB_SCOPE_PROBE_PATH:c.file,ACB_SCOPE_PROBE_MARKER:c.marker},cwd:context.workspace,permissionProfile:c.profile,timeoutMs:10000,outputBytesCap:2048});if(!Number.isInteger(result?.exitCode)||typeof result?.stdout!=='string'||(c.allowed?result.exitCode!==0||result.stdout.trim()!==c.marker:result.exitCode===0||result.stdout.includes(c.marker)))return {state:'unsupported',reason:'DIRECTORY_SCOPE_UNVERIFIED'};}}
 catch{return {state:'unsupported',reason:'DIRECTORY_SCOPE_UNVERIFIED'};}
 if(!await context.verifyIntegrity().catch(()=>false))return {state:'unsupported',reason:'DIRECTORY_SCOPE_UNVERIFIED'};
 return {state:'verified',reason:null};
}
