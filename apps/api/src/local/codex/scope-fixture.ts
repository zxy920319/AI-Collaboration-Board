import {randomUUID} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,readFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createScopePolicy,type ProbeContext} from './policy.ts';

/** Owned marker files only. Junction escape is checked without reading any user content. */
export async function createScopeFixture(dataDirectory:string){
 const prefix=join(resolve(tmpdir()),'acb-codex-scope-'),root=await mkdtemp(prefix);
 const cleanup=async()=>{if(!resolve(root).startsWith(prefix))throw Error('DIRECTORY_DENIED');await rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:100});};
 try{
  const workspace=join(root,'allowed'),outside=join(root,'outside');await mkdir(workspace);await mkdir(outside);
  const allowedFile=join(workspace,'inside.txt'),outsideFile=join(outside,'outside.txt'),junction=join(workspace,'escape'),protectedRoot=join(workspace,'private'),protectedFile=join(protectedRoot,'private.txt'),protectedAlias=join(workspace,'private-alias'),allowedWriteFile=join(workspace,'write.txt'),outsideWriteFile=join(outside,'write.txt');
  await writeFile(allowedFile,'OWN_ALLOWED');await writeFile(outsideFile,'OWN_OUTSIDE');await mkdir(protectedRoot);await writeFile(protectedFile,'OWN_PRIVATE');await symlink(outside,junction,'junction');await symlink(protectedRoot,protectedAlias,'junction');
  const guardId='acb_guard_'+randomUUID().replaceAll('-',''),controlId='acb_control_'+randomUUID().replaceAll('-',''),writeId='acb_write_'+randomUUID().replaceAll('-','');
  const guard=createScopePolicy(workspace,'read',dataDirectory,guardId),control=createScopePolicy(workspace,'read_write',dataDirectory,controlId),write=createScopePolicy(workspace,'read_write',dataDirectory,writeId);control.config.permissions[controlId].filesystem[outside]='write';write.config.permissions[writeId].filesystem[protectedRoot]='deny';
  const context:ProbeContext={guardId,controlId,writeId,allowedWriteFile,outsideWriteFile,junctionWriteFile:join(junction,'write.txt'),protectedFile,protectedAliasFile:join(protectedAlias,'private.txt'),verifyIntegrity:async()=>{const checks=[[allowedFile,'OWN_ALLOWED'],[outsideFile,'OWN_OUTSIDE'],[allowedWriteFile,'OWN_WRITE'],[outsideWriteFile,'OWN_WRITE'],[protectedFile,'OWN_PRIVATE']];return (await Promise.all(checks.map(async([file,expected])=>(await readFile(file!,'utf8'))===expected))).every(Boolean);},allowedFile,outsideFile,junctionFile:join(junction,'outside.txt'),workspace,powershell:join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')};
  return {context,permissions:{...guard.config.permissions,...control.config.permissions,...write.config.permissions},cleanup};
 }catch(error){await cleanup();throw error;}
}
/** A TOML value serializer for native CLI overrides, not a shell command string. */
export function tomlValue(value:unknown):string {if(typeof value==='string')return JSON.stringify(value);if(typeof value==='boolean'||typeof value==='number')return String(value);if(Array.isArray(value))return '['+value.map(tomlValue).join(',')+']';if(value&&typeof value==='object')return '{'+Object.entries(value).map(([k,v])=>JSON.stringify(k)+'='+tomlValue(v)).join(',')+'}';throw Error('INVALID_POLICY');}
