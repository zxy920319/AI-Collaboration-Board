import {existsSync,lstatSync,mkdirSync,readFileSync,writeFileSync,renameSync,unlinkSync,realpathSync} from 'node:fs';
import {join,resolve,parse,delimiter,isAbsolute,dirname} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync,execFile} from 'node:child_process';
const hash=b=>createHash('sha256').update(b).digest('hex');
export function protectUserData(input,decode=false){
 if(process.platform!=='win32')throw Error('OS_SECRET_STORE_UNAVAILABLE');const method=decode?'Unprotect':'Protect';
 const script=`Add-Type -AssemblyName System.Security; $ErrorActionPreference='Stop'; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::${method}($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))`;
 try{return Buffer.from(execFileSync(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{input:input.toString('base64'),encoding:'utf8',windowsHide:true,stdio:['pipe','pipe','pipe'],timeout:15000}).trim(),'base64');}catch{throw Error('OS_SECRET_STORE_UNAVAILABLE');}
}
function directory(path){const absolute=resolve(path);let current=parse(absolute).root;for(const part of absolute.slice(current.length).split(/[\\/]/).filter(Boolean)){current=join(current,part);if(!existsSync(current))mkdirSync(current);if(!lstatSync(current).isDirectory()||lstatSync(current).isSymbolicLink())throw Error('UNSAFE_PROFILE_DIRECTORY');}if(realpathSync.native(absolute).toLowerCase()!==absolute.toLowerCase())throw Error('UNSAFE_PROFILE_DIRECTORY');return absolute;}
function atomic(file,body){if(existsSync(file)&&lstatSync(file).isSymbolicLink())throw Error('UNSAFE_PROFILE_DIRECTORY');const temp=join(parse(file).dir,randomUUID()+'.tmp');try{writeFileSync(temp,body,{flag:'wx',mode:0o600});renameSync(temp,file);}finally{if(existsSync(temp))unlinkSync(temp);}}
export function detectCodex(env=process.env){
 const candidates=[...(env.PATH??env.Path??'').split(delimiter).filter(Boolean).map(p=>join(p,'codex.exe')),join(env.LOCALAPPDATA??'', 'Programs','OpenAI','Codex','bin','codex.exe'),join(env.APPDATA??'','npm','node_modules','@openai','codex-win32-x64','vendor','x86_64-pc-windows-msvc','bin','codex.exe'),join(env.APPDATA??'','npm','node_modules','@openai','codex','vendor','x86_64-pc-windows-msvc','codex','codex.exe')];
 for(const candidate of candidates){if(!isAbsolute(candidate)||!existsSync(candidate))continue;try{const binary=realpathSync.native(candidate),output=execFileSync(binary,['--version'],{env,encoding:'utf8',windowsHide:true,timeout:8000,stdio:['pipe','pipe','pipe']}),version=output.match(/[0-9]+[.][0-9]+[.][0-9]+(?:[-.a-zA-Z0-9]*)/)?.[0]??null;let auth='unknown';try{execFileSync(binary,['login','status'],{env,windowsHide:true,timeout:8000,stdio:['pipe','pipe','pipe']});auth='authenticated';}catch(error){if(error.status===1)auth='auth_required';}return {binary,version,auth};}catch{}}
 return {binary:null,version:null,auth:'unknown'};
}
export function createCodexConnectionNative({profileDirectory,skillDirectory,sourcePath,nodeBinary,cliEntry,cliLauncher,protect=protectUserData,env=process.env}){
 const credentialFile=join(resolve(profileDirectory),'credential.dpapi');
 function assertSelectedWorkspace(){if(!cliLauncher)return;try{const selected=JSON.parse(readFileSync(join(dirname(resolve(cliLauncher)),'installation.json'),'utf8')).data_directory;if(typeof selected!=='string')throw Error();const actual=env.WITCHUP_DATA_DIR??env.ACB_DATA_DIR??selected;if(resolve(actual).toLowerCase()!==resolve(selected).toLowerCase())throw Error();}catch{throw Error('CODEX_WORKSPACE_NOT_SELECTED');}}
 function ownedSkill(){
  if(!cliLauncher)return false;
  try{const root=resolve(skillDirectory),file=join(root,'SKILL.md'),manifest=join(root,'.witchup-managed.json');directory(root);if(lstatSync(file).isSymbolicLink()||lstatSync(manifest).isSymbolicLink())return false;const saved=JSON.parse(readFileSync(manifest,'utf8'));return saved.installation_root?.toLowerCase()===dirname(resolve(cliLauncher)).toLowerCase()&&saved.sha256===hash(readFileSync(file));}catch{return false;}
 }

 return {
  detect:()=>detectCodex(env),
  async verifyAccess(){assertSelectedWorkspace();const binary=cliLauncher?join(env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'):nodeBinary,args=cliLauncher?['-NoProfile','-NonInteractive','-File',cliLauncher,'status']:[cliEntry,'status'];return new Promise(finish=>{execFile(binary,args,{env:{...env,WITCHUP_AGENT_DIR:dirname(resolve(profileDirectory))},windowsHide:true,encoding:'utf8',timeout:30000,maxBuffer:1024*1024},(error,stdout)=>{if(error){finish(false);return;}try{finish(JSON.parse(stdout).connected===true);}catch{finish(false);}});});},
  profileReady(agentId){try{const value=JSON.parse(protect(readFileSync(credentialFile),true).toString('utf8'));return value.agent_id===agentId&&/^acb_[a-f0-9]{64}$/.test(value.credential);}catch{return false;}},
  saveAuthorization({agentId,credential}){
   assertSelectedWorkspace();
   const root=directory(profileDirectory),file=join(root,'credential.dpapi'),marker=join(root,'.witchup-codex-profile');if(existsSync(file)&&!existsSync(marker))throw Error('PROFILE_ALREADY_CONFIGURED');const prior=existsSync(file)?readFileSync(file):null;
   const data=protect(Buffer.from(JSON.stringify({version:2,agent_id:agentId,credential})));atomic(file,data);if(!existsSync(marker))atomic(marker,'witchup-codex-profile/1');
   return ()=>{if(prior)atomic(file,prior);else if(existsSync(file))unlinkSync(file);};
  },
  refreshSkill(){if(!ownedSkill())return false;this.installSkill();return true;},
  removeSkill(){if(!ownedSkill())return false;unlinkSync(join(skillDirectory,'SKILL.md'));unlinkSync(join(skillDirectory,'.witchup-managed.json'));return true;},
  installSkill(){
   const root=directory(skillDirectory),file=join(root,'SKILL.md'),manifest=join(root,'.witchup-managed.json');
   if(existsSync(file)){let old;try{old=JSON.parse(readFileSync(manifest,'utf8'));}catch{throw Error('CODEX_SKILL_MODIFIED');}if(hash(readFileSync(file))!==old.sha256)throw Error('CODEX_SKILL_MODIFIED');if(old.installation_root&&(!cliLauncher||old.installation_root.toLowerCase()!==dirname(resolve(cliLauncher)).toLowerCase()))throw Error('CODEX_SKILL_OWNED_BY_OTHER_INSTALLATION');}
   const quote=value=>value.replaceAll("'","''"),command=cliLauncher?"& '"+quote(join(env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'))+"' -NoProfile -File '"+quote(cliLauncher)+"'":"& '"+quote(nodeBinary)+"' '"+quote(cliEntry)+"'";
   const body=readFileSync(sourcePath,'utf8').replaceAll('{{WITCHUP}}',command).replaceAll('{{NODE}}',nodeBinary.replaceAll("'","''")).replaceAll('{{CLI}}',cliEntry.replaceAll("'","''"));
   const previous=existsSync(file)?readFileSync(file):null,oldManifest=existsSync(manifest)?readFileSync(manifest):null;
   try{atomic(file,body);atomic(manifest,JSON.stringify({format:2,sha256:hash(body),installation_root:cliLauncher?dirname(resolve(cliLauncher)):null}));}catch(error){if(previous)atomic(file,previous);else if(existsSync(file))unlinkSync(file);if(oldManifest)atomic(manifest,oldManifest);else if(existsSync(manifest))unlinkSync(manifest);throw error;}
  }
 };
}
