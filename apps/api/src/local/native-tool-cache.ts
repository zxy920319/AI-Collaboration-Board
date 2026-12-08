import {existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,realpathSync,renameSync,rmSync,writeFileSync,openSync,fsyncSync,closeSync} from 'node:fs';
import {join,resolve,relative,isAbsolute,sep,dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {contentHash} from './canonical.ts';
import {maximumToolBytes,parseToolArtifact} from './tool-source.ts';

export type NativeToolPin={id:string;kind:'skill'|'mcp';version:string;source:string;content_sha256:string};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
/** Derived cache only. Callers hold the native session's idle lock before preparing
 * a runtime. Historical pins are immutable; no downloaded code is executed here. */
export function createNativeToolCache(dataDirectory:string){
 const base=resolve(dataDirectory),root=join(base,'native-tools');
 function safe(path:string,create=false){
  const rel=relative(base,path);if(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep))throw Error('TOOL_CACHE_DENIED');
  let at=base;for(const part of ['',...rel.split(sep).filter(Boolean)]){
   at=part?join(at,part):at;if(!existsSync(at)){if(!create)throw Error('TOOL_CACHE_MISSING');mkdirSync(at,{mode:0o700});}
   const stat=lstatSync(at);if(!stat.isDirectory()||stat.isSymbolicLink()||realpathSync(at).toLowerCase()!==resolve(at).toLowerCase())throw Error('TOOL_CACHE_DENIED');
  }return path;
 }
 function file(path:string){safe(dirname(path));const stat=lstatSync(path);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>maximumToolBytes||realpathSync(path).toLowerCase()!==resolve(path).toLowerCase())throw Error('TOOL_CACHE_DENIED');return readFileSync(path);}
 const identity=(project:string,pin:NativeToolPin)=>{if(!uuid.test(project)||!uuid.test(pin.id))throw Error('TOOL_CACHE_DENIED');return contentHash({project,...pin});};
 function pinPath(project:string,pin:NativeToolPin){return join(root,'pins',project,pin.id,identity(project,pin),'artifact');}
 function inspect(project:string,pin:NativeToolPin){const path=pinPath(project,pin);try{return parseToolArtifact(pin.kind,file(path),pin.content_sha256);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT'||(error as Error).message==='TOOL_CACHE_MISSING')return null;throw error;}}
 function durable(path:string,bytes:Buffer|string){const fd=openSync(path,'wx',0o600);try{writeFileSync(fd,bytes);fsyncSync(fd);}finally{closeSync(fd);}}
 function publish(project:string,pin:NativeToolPin,bytes:Buffer){
  parseToolArtifact(pin.kind,bytes,pin.content_sha256);const path=pinPath(project,pin);if(existsSync(path)){inspect(project,pin);return;}
  safe(dirname(path),true);const stage=join(dirname(path),randomUUID()+'.stage');durable(stage,bytes);
  // Only service-owned cache files are eligible. No replacement of corrupt pins.
  try{if(existsSync(path)){inspect(project,pin);return;}renameSync(stage,path);}finally{if(existsSync(stage))rmSync(stage);}
 }
 function prepare(project:string,session:string,pins:NativeToolPin[]){
  if(!uuid.test(project)||!uuid.test(session))throw Error('TOOL_CACHE_DENIED');
  const artifacts=pins.map(pin=>{const artifact=inspect(project,pin);if(!artifact)throw Error('TOOL_CACHE_MISSING');return artifact;}),names=new Set<string>();
  for(const artifact of artifacts){const key=artifact.kind+':'+artifact.name;if(names.has(key))throw Error('TOOL_NAME_CONFLICT');names.add(key);}
  const parent=safe(join(root,'runtime',project),true),target=join(parent,session),stage=safe(join(parent,randomUUID()+'.stage'),true),retired=join(parent,randomUUID()+'.retired');
  const signature=contentHash(pins),mcpConfig:Record<string,unknown>={};
  try{
   safe(join(stage,'.codex-plugin'),true);durable(join(stage,'.codex-plugin','plugin.json'),JSON.stringify({name:'acb-project-tools',version:signature}));
   for(const a of artifacts)if(a.kind==='skill'){const directory=safe(join(stage,'skills',a.name),true);durable(join(directory,'SKILL.md'),a.body);}else mcpConfig['mcp_servers.acb_'+a.name]={url:a.url,startup_timeout_sec:15};
   if(existsSync(target)){safe(target);renameSync(target,retired);}
   try{renameSync(stage,target);}catch(error){if(existsSync(retired))renameSync(retired,target);throw error;}
   return {root:target,signature,mcpConfig};
  }finally{for(const path of [stage,retired])if(existsSync(path)){safe(path);rmSync(path,{recursive:true});}}
 }
 function verifyRuntime(project:string,session:string,pins:NativeToolPin[]){
  if(!uuid.test(project)||!uuid.test(session))throw Error('TOOL_CACHE_DENIED');const target=join(root,'runtime',project,session),expected=new Map<string,string>();
  expected.set(join('.codex-plugin','plugin.json'),JSON.stringify({name:'acb-project-tools',version:contentHash(pins)}));
  for(const pin of pins){const a=inspect(project,pin);if(!a)throw Error('TOOL_RUNTIME_CHANGED');if(a.kind==='skill')expected.set(join('skills',a.name,'SKILL.md'),a.body);}
  function visit(path:string){safe(path);for(const name of readdirSync(path)){const child=join(path,name),stat=lstatSync(child);if(stat.isSymbolicLink())throw Error('TOOL_RUNTIME_CHANGED');if(stat.isDirectory()){const key=relative(target,child);if(![...expected.keys()].some(k=>k.startsWith(key+sep)))throw Error('TOOL_RUNTIME_CHANGED');visit(child);}else{const key=relative(target,child),value=expected.get(key);if(value===undefined||file(child).toString('utf8')!==value)throw Error('TOOL_RUNTIME_CHANGED');expected.delete(key);}}}
  try{visit(target);if(expected.size)throw Error('TOOL_RUNTIME_CHANGED');}catch{throw Error('TOOL_RUNTIME_CHANGED');}
 }
 return {publish,inspect,prepare,pinPath,verifyRuntime};
}
export type NativeToolCache=ReturnType<typeof createNativeToolCache>;
