import { randomUUID } from 'node:crypto';
import { realpathSync, statSync,lstatSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep, win32,dirname } from 'node:path';
import type { Store } from './store.ts';
import { readNativeFile,inspectNativeFile } from './native-file.ts';

const denied=()=>new Error('DIRECTORY_DENIED');
function contained(root:string,path:string) {
  const rel=relative(root,path);
  return rel!=='' && rel!=='..' && !rel.startsWith('..'+sep) && !isAbsolute(rel);
}
/** Native-only entry point: browser request bodies cannot authorize paths. */
export function grantDirectory(store:Store,path:string,access:'read'|'read_write'='read'):string {
  const root=realpathSync(path);
  if(!statSync(root).isDirectory()) throw denied();
  const id=randomUUID();
  store.db.prepare('INSERT INTO directory_grants(id,canonical_root,access) VALUES (?,?,?)').run(id,root,access);
  return id;
}
export function revokeDirectory(store:Store,id:string) {
  store.db.prepare('UPDATE directory_grants SET revoked=1 WHERE id=?').run(id);
}
export function readGrantedFile(store:Store,id:string,path:string,limit=1024*1024):Buffer {
  if(!Number.isSafeInteger(limit)||limit<1||limit>10*1024*1024) throw denied();
  const grant=store.db.prepare('SELECT canonical_root FROM directory_grants WHERE id=? AND revoked=0').get(id);
  if(!grant||isAbsolute(path)||win32.isAbsolute(path)||path.includes('\0')||path.split(/[\\/]/).includes('..')) throw denied();
  const root=String(grant.canonical_root);
  let canonical:string;
  try {canonical=realpathSync(resolve(root,path));} catch {throw denied();}
  if(!contained(root,canonical)) throw denied();
  return readNativeFile(root,canonical,limit);
}

/** Explicit metadata observation only; no file body is returned or copied. */
export function inspectGrantedFile(store:Store,id:string,path:string){
 const grant=store.db.prepare('SELECT canonical_root FROM directory_grants WHERE id=? AND revoked=0').get(id);
 if(!grant||typeof path!=='string'||!path||isAbsolute(path)||win32.isAbsolute(path)||path.includes('\0')||path.split(/[\\/]/).includes('..'))throw denied();
 const root=String(grant.canonical_root);let canonical:string;
 try{if(realpathSync(root).toLowerCase()!==root.toLowerCase())throw denied();}catch{throw denied();}
 const candidate=resolve(root,path);
 try{canonical=realpathSync(candidate);}catch(error){
  if((error as NodeJS.ErrnoException).code!=='ENOENT')throw denied();
  let ancestor=dirname(candidate);for(;;){
   try{lstatSync(ancestor);}catch(failure){if((failure as NodeJS.ErrnoException).code==='ENOENT'&&ancestor!==root&&dirname(ancestor)!==ancestor){ancestor=dirname(ancestor);continue;}throw denied();}
   let actual:string;try{actual=realpathSync(ancestor);}catch{throw denied();}
   if(actual.toLowerCase()===root.toLowerCase()||contained(root,actual))throw Error('SOURCE_MISSING');throw denied();
  }
 }

 if(!contained(root,canonical)||!statSync(canonical).isFile())throw denied();
 return inspectNativeFile(root,canonical);
}
