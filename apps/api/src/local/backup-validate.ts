import {DatabaseSync} from 'node:sqlite';
import {createReadStream} from 'node:fs';
import {lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {openStore,migrations} from './store.ts';
import {exportTableInventory} from './export-inventory.ts';
import {contentHash} from './canonical.ts';
import {validateImage} from './image.ts';
import {validateBackupGraph} from './backup-graph.ts';
type Row=Record<string,any>;
let expectedSchema:unknown;
const schema=(db:DatabaseSync)=>db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all();
const checksum=()=>{throw Error('BACKUP_CHECKSUM_MISMATCH');};
/** Read-only verification of the private, closed online snapshot, never a migration or activation. */
export async function validateSnapshotFile(file:string){
 const before=await lstat(file);if(!before.isFile()||before.isSymbolicLink())throw Error('INVALID_BACKUP_SOURCE');
 if(!expectedSchema){const template=openStore(':memory:');try{expectedSchema=schema(template.db);}finally{template.close();}}
 const db=new DatabaseSync(file,{readOnly:true,allowExtension:false});let originals=0,images=0,missing=0;
 try{
  if(db.prepare('PRAGMA user_version').get()!.user_version!==migrations.at(-1)!.version)throw Error('BACKUP_SCHEMA_UNSUPPORTED');
  if(contentHash(schema(db))!==contentHash(expectedSchema))throw Error('BACKUP_SCHEMA_MISMATCH');
  const recorded=db.prepare('SELECT version,checksum FROM schema_migrations ORDER BY version').all();if(recorded.length!==migrations.length||recorded.some((r,i)=>r.version!==migrations[i]!.version||r.checksum!==createHash('sha256').update(migrations[i]!.sql).digest('hex')))throw Error('BACKUP_SCHEMA_MISMATCH');
  if(db.prepare('PRAGMA integrity_check').all().some(r=>r.integrity_check!=='ok')||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('BACKUP_DATABASE_INVALID');
  validateBackupGraph(db);
  const counts:Record<string,number>={};for(const table of Object.keys(exportTableInventory)){const n=Number(db.prepare('SELECT count(*) n FROM '+table).get()!.n);if(!Number.isSafeInteger(n)||n<0)throw Error('BACKUP_DATABASE_INVALID');counts[table]=n;}
  for(const table of ['spec_revisions','instruction_revisions'])for(const row of db.prepare('SELECT body,sha256 FROM '+table).iterate()){if(createHash('sha256').update(String(row.body)).digest('hex')!==row.sha256)checksum();originals++;}
  for(const [table,column]of [['context_snapshots','content'],['completions','record'],['parent_closures','record'],['confirmations','record'],['decisions','record'],['delivery_reports','record']] as const)for(const row of db.prepare('SELECT '+column+' value,sha256 FROM '+table).iterate()){if(row.sha256===null){missing++;continue;}if(contentHash(JSON.parse(String(row.value)))!==row.sha256)checksum();originals++;}
  for(const row of db.prepare('SELECT record FROM spec_import_sources').iterate()){const r=JSON.parse(String(row.record));if(createHash('sha256').update(r.body).digest('hex')!==r.sha256||createHash('sha256').update(r.body.replace(/\r\n?/g,'\n')).digest('hex')!==r.normalized_sha256)checksum();originals++;}
  for(const row of db.prepare('SELECT entries,sha256 FROM tool_manifest_revisions').iterate()){if(contentHash(JSON.parse(String(row.entries)))!==row.sha256)checksum();originals++;}
  for(const row of db.prepare('SELECT id,record,length(content) size FROM attachments').iterate()){
   const metadata=JSON.parse(String(row.record));if(!Number.isSafeInteger(row.size)||Number(row.size)<1||Number(row.size)>10*1024*1024||row.size!==metadata.byte_length)checksum();
   const bytes=Buffer.from(db.prepare('SELECT content FROM attachments WHERE id=?').get(String(row.id))!.content as Uint8Array);if(createHash('sha256').update(bytes).digest('hex')!==metadata.sha256)checksum();
   let decoded:Row;try{decoded=await validateImage(bytes,metadata.media_type);}catch{throw Error('BACKUP_IMAGE_INVALID');}if(['sha256','byte_length','width','height','frames'].some(k=>decoded[k]!==metadata[k]))checksum();images++;
  }
  const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);const after=await lstat(file);if(after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ino!==before.ino||after.dev!==before.dev)throw Error('BACKUP_SOURCE_CHANGED');
  return {schema_version:migrations.at(-1)!.version,byte_length:after.size,sha256:hash.digest('hex'),table_counts:counts,attachments_checked:images,originals_checked:originals,legacy_checksums_unavailable:missing};
 }finally{db.close();}
}
