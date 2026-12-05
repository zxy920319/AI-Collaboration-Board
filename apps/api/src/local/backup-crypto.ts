import type {CipherGCM,DecipherGCM} from 'node:crypto';
import {createCipheriv,createDecipheriv,randomBytes,randomUUID,scrypt} from 'node:crypto';
import {open,lstat,link,unlink} from 'node:fs/promises';
import {dirname,basename,join} from 'node:path';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const magic=Buffer.from('ACBPHY01'),maximum=64*1024*1024*1024,tagBytes=16;
type Header={version:1;algorithm:'aes-256-gcm';kdf:'scrypt';N:32768;r:8;p:1;salt:string;nonce:string;length:number};
type Options={beforePublish?:()=>void|Promise<void>};
export function assertBackupPassphrase(password:string){if(typeof password!=='string'||!password.length)throw Error('BACKUP_CREDENTIAL_REQUIRED');if([...password].length<12||Buffer.byteLength(password)>1024||[...password].some(c=>c.codePointAt(0)!>=0xd800&&c.codePointAt(0)!<=0xdfff))throw Error('INVALID_BACKUP_PASSPHRASE');}
const derive=(password:string,salt:Buffer)=>new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024},(error,key)=>error?reject(error):resolve(key)));
async function absent(path:string){try{await lstat(path);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return;throw error;}throw Error('BACKUP_TARGET_EXISTS');}
async function sourceFile(path:string){const info=await lstat(path);if(!info.isFile()||info.isSymbolicLink()||info.size<1)throw Error('INVALID_BACKUP_SOURCE');return open(path,'r');}
function counter(expected:number){let bytes=0;return new Transform({transform(chunk,_,done){bytes+=chunk.length;if(bytes>expected)done(Error('BACKUP_LENGTH_MISMATCH'));else done(null,chunk);},flush(done){done(bytes===expected?undefined:Error('BACKUP_LENGTH_MISMATCH'));}});}
function parseHeader(bytes:Buffer):Header{
 let h:any;try{h=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('INVALID_BACKUP_HEADER');}
 const fields=['version','algorithm','kdf','N','r','p','salt','nonce','length'];if(!h||typeof h!=='object'||Array.isArray(h)||Object.keys(h).length!==fields.length||fields.some(key=>!Object.hasOwn(h,key))||h.version!==1||h.algorithm!=='aes-256-gcm'||h.kdf!=='scrypt'||h.N!==32768||h.r!==8||h.p!==1||!Number.isSafeInteger(h.length)||h.length<1||h.length>maximum)throw Error('INVALID_BACKUP_HEADER');
 for(const [key,size]of [['salt',32],['nonce',12]] as const)if(typeof h[key]!=='string'||Buffer.from(h[key],'base64').length!==size||Buffer.from(h[key],'base64').toString('base64')!==h[key])throw Error('INVALID_BACKUP_HEADER');return h;
}
/** Payload is opaque. Callers own a private source/staging directory, never a provider profile. */
export async function sealBackupFile(source:string,target:string,password:string,options:Options={}){return transformFile(source,target,password,false,options);}
/** Plaintext stays under a private temporary name until authentication and exclusive publication succeed. */
export async function unsealBackupFile(source:string,target:string,password:string,options:Options={}){return transformFile(source,target,password,true,options);}
async function transformFile(source:string,target:string,password:string,decrypt:boolean,options:Options){
 assertBackupPassphrase(password);await absent(target);const input=await sourceFile(source),temporary=join(dirname(target),'.'+basename(target)+'.partial-'+randomUUID());let output:Awaited<ReturnType<typeof open>>|undefined,key:Buffer|undefined,created=false;
 try{
  const before=await input.stat();let header:Header,prefix:Buffer,start=0,tag:Buffer|undefined;
  if(decrypt){const fixed=Buffer.alloc(12);if((await input.read(fixed,0,12,0)).bytesRead!==12||!fixed.subarray(0,8).equals(magic))throw Error('INVALID_BACKUP_HEADER');const length=fixed.readUInt32BE(8);if(length<2||length>2048||before.size<12+length+tagBytes+1)throw Error('INVALID_BACKUP_HEADER');const encoded=Buffer.alloc(length);if((await input.read(encoded,0,length,12)).bytesRead!==length)throw Error('INVALID_BACKUP_HEADER');header=parseHeader(encoded);start=12+length;if(before.size!==start+header.length+tagBytes)throw Error('BACKUP_LENGTH_MISMATCH');prefix=Buffer.concat([fixed,encoded]);tag=Buffer.alloc(tagBytes);if((await input.read(tag,0,tagBytes,before.size-tagBytes)).bytesRead!==tagBytes)throw Error('INVALID_BACKUP_HEADER');}
  else{if(before.size>maximum)throw Error('BACKUP_TOO_LARGE');header={version:1,algorithm:'aes-256-gcm',kdf:'scrypt',N:32768,r:8,p:1,salt:randomBytes(32).toString('base64'),nonce:randomBytes(12).toString('base64'),length:before.size};const encoded=Buffer.from(JSON.stringify(header)),fixed=Buffer.alloc(12);magic.copy(fixed);fixed.writeUInt32BE(encoded.length,8);prefix=Buffer.concat([fixed,encoded]);}
  key=await derive(password,Buffer.from(header.salt,'base64'));output=await open(temporary,'wx',0o600);created=true;
  const nonce=Buffer.from(header.nonce,'base64'),cipher=decrypt?createDecipheriv('aes-256-gcm',key,nonce):createCipheriv('aes-256-gcm',key,nonce);cipher.setAAD(prefix);if(decrypt)(cipher as DecipherGCM).setAuthTag(tag!);else await output.write(prefix);
  try{await pipeline(input.createReadStream({start,end:start+header.length-1,autoClose:true}),counter(header.length),cipher,output.createWriteStream({start:decrypt?0:prefix.length,autoClose:true}));}catch(error){if(decrypt&&error instanceof Error&&/authenticate|bad decrypt/i.test(error.message))throw Error('BACKUP_AUTHENTICATION_FAILED');throw error;}
  output=undefined;const after=await lstat(source);if(after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ino!==before.ino||after.dev!==before.dev)throw Error('BACKUP_SOURCE_CHANGED');output=await open(temporary,'r+');if(!decrypt)await output.write((cipher as CipherGCM).getAuthTag(),0,tagBytes,prefix.length+header.length);await output.sync();await output.close();output=undefined;
  await options.beforePublish?.();await link(temporary,target);return {format_version:1 as const,plaintext_bytes:header.length};
 }finally{key?.fill(0);await output?.close().catch(()=>{});await input.close().catch(()=>{});if(created)await unlink(temporary).catch(()=>{});}
}
