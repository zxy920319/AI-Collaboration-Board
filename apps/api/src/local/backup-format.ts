import {createReadStream,createWriteStream} from 'node:fs';
import {open,lstat,link,unlink} from 'node:fs/promises';
import {dirname,basename,join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import type {validateSnapshotFile} from './backup-validate.ts';
import {exportTableInventory} from './export-inventory.ts';
import {migrations} from './store.ts';
type DatabaseDescriptor=Awaited<ReturnType<typeof validateSnapshotFile>>;
const magic=Buffer.from('ACBPAY01'),maxBytes=64*1024*1024*1024,maxDraftBytes=8*1024*1024,maxHeaderBytes=65536;
const fields=(value:any,names:string[])=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===names.length&&names.every(k=>Object.hasOwn(value,k));
const sha=(v:any)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),uuid=(v:any)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v),integer=(v:any,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const tableCounts=(d:any)=>d.table_counts&&typeof d.table_counts==='object'&&!Array.isArray(d.table_counts)&&
 (d.schema_version===migrations.at(-1)!.version?fields(d.table_counts,Object.keys(exportTableInventory)):
  Object.keys(d.table_counts).length>0&&Object.keys(d.table_counts).every(key=>Object.hasOwn(exportTableInventory,key)))&&
 Object.values(d.table_counts).every(v=>integer(v));
const policy={runtime:'inactive_on_restore',external_secrets:'excluded',provider_profiles:'excluded',capture:'separate_database_and_draft_snapshots'} as const;
export function validateBackupDrafts(bytes:Buffer){
 if(bytes.length<1||bytes.length>maxDraftBytes)throw Error('INVALID_BACKUP_DRAFTS');let input:any;try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('INVALID_BACKUP_DRAFTS');}
 function snapshot(value:any){if(!fields(value,['owner','drafts'])||!uuid(value.owner)||!value.drafts||typeof value.drafts!=='object'||Array.isArray(value.drafts))throw Error('INVALID_BACKUP_DRAFTS');
  for(const [key,raw]of Object.entries(value.drafts)){if(key.length>256||!/^acb:draft:v1:[a-z0-9:-]+$/.test(key)||typeof raw!=='string'||raw.length>1500000)throw Error('INVALID_BACKUP_DRAFTS');let record;try{record=JSON.parse(raw);}catch{throw Error('INVALID_BACKUP_DRAFTS');}if(!record||typeof record!=='object'||Array.isArray(record))throw Error('INVALID_BACKUP_DRAFTS');}return Object.keys(value.drafts).length;}
 if(!fields(input,['owner','drafts'])&&!fields(input,['owner','drafts','history']))throw Error('INVALID_BACKUP_DRAFTS');const history=input.history??[];if(!Array.isArray(history)||history.length>100)throw Error('INVALID_BACKUP_DRAFTS');let count=snapshot({owner:input.owner,drafts:input.drafts});for(const prior of history)count+=snapshot(prior);if(count>1000)throw Error('INVALID_BACKUP_DRAFTS');
 return {owner_id:input.owner as string,byte_length:bytes.length,sha256:hash(bytes),records:count};
}
function validateManifest(m:any){
 if(!fields(m,['format_version','backup_id','created_at','database','drafts','policy'])||m.format_version!==1||!uuid(m.backup_id)||typeof m.created_at!=='string'||!Number.isFinite(Date.parse(m.created_at))||!fields(m.policy,Object.keys(policy))||Object.entries(policy).some(([key,value])=>m.policy[key]!==value))throw Error('INVALID_BACKUP_MANIFEST');
 const d=m.database;if(!fields(d,['schema_version','byte_length','sha256','table_counts','attachments_checked','originals_checked','legacy_checksums_unavailable'])||!integer(d.schema_version)||d.schema_version<1||!integer(d.byte_length,maxBytes)||d.byte_length<1||!sha(d.sha256)||!tableCounts(d)||!integer(d.attachments_checked)||!integer(d.originals_checked)||!integer(d.legacy_checksums_unavailable))throw Error('INVALID_BACKUP_MANIFEST');
 const drafts=m.drafts;if(!fields(drafts,['owner_id','byte_length','sha256','records'])||!uuid(drafts.owner_id)||!integer(drafts.byte_length,maxDraftBytes)||drafts.byte_length<1||!sha(drafts.sha256)||!integer(drafts.records,1000))throw Error('INVALID_BACKUP_MANIFEST');return m as {format_version:1;backup_id:string;created_at:string;database:DatabaseDescriptor;drafts:ReturnType<typeof validateBackupDrafts>;policy:typeof policy};
}
/** Fixed parts, not an archive of filenames. This plaintext payload stays in private staging. */
export async function writeBackupPayload(database:string,descriptor:DatabaseDescriptor,drafts:Buffer,target:string,options:{backupId?:string}={}){
 const manifest=validateManifest({format_version:1,backup_id:options.backupId??randomUUID(),created_at:new Date().toISOString(),database:descriptor,drafts:validateBackupDrafts(drafts),policy}),encoded=Buffer.from(JSON.stringify(manifest));if(encoded.length>maxHeaderBytes)throw Error('INVALID_BACKUP_MANIFEST');const prefix=Buffer.alloc(12);magic.copy(prefix);prefix.writeUInt32BE(encoded.length,8);
 try{await lstat(target);throw Error('BACKUP_TARGET_EXISTS');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const before=await lstat(database);if(!before.isFile()||before.isSymbolicLink()||before.size!==descriptor.byte_length)throw Error('BACKUP_CHECKSUM_MISMATCH');if(12+encoded.length+descriptor.byte_length+drafts.length>maxBytes)throw Error('BACKUP_TOO_LARGE');
 const temporary=join(dirname(target),'.'+basename(target)+'.partial-'+randomUUID());let created=false;
 try{const owned=await open(temporary,'wx',0o600);created=true;await owned.close();async function* parts(){yield prefix;yield encoded;const digest=createHash('sha256');let size=0;for await(const chunk of createReadStream(database)){size+=chunk.length;if(size>descriptor.byte_length)throw Error('BACKUP_CHECKSUM_MISMATCH');digest.update(chunk);yield chunk;}if(size!==descriptor.byte_length||digest.digest('hex')!==descriptor.sha256)throw Error('BACKUP_CHECKSUM_MISMATCH');yield drafts;}
  await pipeline(Readable.from(parts()),createWriteStream(temporary,{flags:'r+',mode:0o600}));const after=await lstat(database);if(after.ino!==before.ino||after.mtimeMs!==before.mtimeMs||after.size!==before.size)throw Error('BACKUP_SOURCE_CHANGED');const durable=await open(temporary,'r+');try{await durable.sync();}finally{await durable.close();}await link(temporary,target);return manifest;
 }finally{if(created)await unlink(temporary).catch(()=>{});}
}
/** Read framing only. Callers must still validate each part's digest/schema before publication. */
export async function inspectBackupPayload(file:string){
 const info=await lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size>maxBytes)throw Error('INVALID_BACKUP_PAYLOAD');const handle=await open(file,'r');try{const prefix=Buffer.alloc(12);if((await handle.read(prefix,0,12,0)).bytesRead!==12||!prefix.subarray(0,8).equals(magic))throw Error('INVALID_BACKUP_PAYLOAD');const size=prefix.readUInt32BE(8);if(size<2||size>maxHeaderBytes||info.size<12+size)throw Error('INVALID_BACKUP_MANIFEST');const encoded=Buffer.alloc(size);if((await handle.read(encoded,0,size,12)).bytesRead!==size)throw Error('INVALID_BACKUP_MANIFEST');let raw;try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(encoded));}catch{throw Error('INVALID_BACKUP_MANIFEST');}const manifest=validateManifest(raw),database_offset=12+size,drafts_offset=database_offset+manifest.database.byte_length;if(info.size!==drafts_offset+manifest.drafts.byte_length)throw Error('BACKUP_LENGTH_MISMATCH');return {manifest,database_offset,drafts_offset};}finally{await handle.close();}
}
