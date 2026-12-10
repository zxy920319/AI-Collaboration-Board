import {existsSync,readFileSync} from 'node:fs';
import {isAbsolute,join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
const unavailable=reason=>({id:'startup',available:false,enabled:false,managed:false,reason,etag:'"startup-unavailable"'});
export function createStartupNative({root,env=process.env}={}){
 const valid=()=>{try{return process.platform==='win32'&&typeof root==='string'&&isAbsolute(root)&&readFileSync(join(root,'.acb-package'),'utf8')==='AI-Collaboration-Board managed package v1'&&existsSync(join(root,'Startup.ps1'));}catch{return false;}};
 const run=(action,etag)=>{if(!valid())throw Error('CAPABILITY_UNAVAILABLE');try{const output=execFileSync(join(env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(resolve(root),'Manage.ps1'),'-Action',action,'-Root',resolve(root),...(etag?['-ExpectedStartupETag',etag]:[])],{env,encoding:'utf8',windowsHide:true,stdio:['pipe','pipe','pipe'],timeout:15000,maxBuffer:16384});const state=JSON.parse(output);if(state.id!=='startup'||typeof state.enabled!=='boolean'||typeof state.managed!=='boolean'||typeof state.etag!=='string')throw Error('INVALID_STARTUP_STATE');return state;}catch(error){const detail=String(error.stderr??'');throw Error(detail.includes('STARTUP_VERSION_MISMATCH')?'VERSION_MISMATCH':detail.includes('STARTUP_CONFIGURATION_MODIFIED')?'STARTUP_CONFIGURATION_MODIFIED':'STARTUP_UNAVAILABLE');}};
 return {getStatus:()=>valid()?run('startup-status'):unavailable('INSTALLATION_REQUIRED'),setEnabled:(enabled,etag)=>run(enabled?'startup-enable':'startup-disable',etag)};
}
