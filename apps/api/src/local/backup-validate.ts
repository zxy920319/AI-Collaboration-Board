import {DatabaseSync} from 'node:sqlite';
import {createReadStream} from 'node:fs';
import {lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {migrate,migrations,configureSqliteReads} from './store.ts';
import {registerMutationFunctions} from './mutation-audit.ts';
import {exportTableInventory} from './export-inventory.ts';
import {contentHash} from './canonical.ts';
import {validateImage} from './image.ts';
import {validateBackupGraph,type GraphBudget} from './backup-graph.ts';
import {validateBackupDeliveries} from './backup-delivery.ts';
type Row=Record<string,any>;
const expectedSchemas=new Map<number,unknown>();
const schema=(db:DatabaseSync)=>{if(Number(db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*'").get()!.n)>1000||db.prepare("SELECT 1 FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' AND (length(sql)>1048576 OR length(name)>256 OR length(tbl_name)>256) LIMIT 1").get())throw Error('BACKUP_SCHEMA_MISMATCH');return db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' ORDER BY type,name").all();};
const checksum=()=>{throw Error('BACKUP_CHECKSUM_MISMATCH');};
/** Frozen historical schemas are used only for private pre-upgrade verification. */
export function validateSnapshotSchema(db:DatabaseSync,version=migrations.at(-1)!.version,graphBudget?:GraphBudget){
 if(!Number.isSafeInteger(version)||version<1||version>migrations.length)throw Error('BACKUP_SCHEMA_UNSUPPORTED');const steps=migrations.slice(0,version);
 if(!expectedSchemas.has(version)){const template=new DatabaseSync(':memory:');registerMutationFunctions(template);try{migrate(template,steps);expectedSchemas.set(version,schema(template));}finally{template.close();}}
 if(db.prepare('PRAGMA user_version').get()!.user_version!==version)throw Error('BACKUP_SCHEMA_UNSUPPORTED');
 if(contentHash(schema(db))!==contentHash(expectedSchemas.get(version)))throw Error('BACKUP_SCHEMA_MISMATCH');
 const recorded=db.prepare('SELECT version,checksum FROM schema_migrations ORDER BY version').all();if(recorded.length!==steps.length||recorded.some((r,i)=>r.version!==steps[i]!.version||r.checksum!==createHash('sha256').update(steps[i]!.sql).digest('hex')))throw Error('BACKUP_SCHEMA_MISMATCH');
 configureSqliteReads(db);
 if(db.prepare('PRAGMA integrity_check(1)').get()?.integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').get())throw Error('BACKUP_DATABASE_INVALID');
 const tables=new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all().map(r=>String(r.name)));
 if(tables.has('nodes')&&tables.has('tickets'))validateBackupGraph(db,graphBudget);
 return tables;
}
/** Read-only verification of the private, closed online snapshot, never a migration or activation. */
export async function validateSnapshotFile(file:string,options:{schemaVersion?:number;graphBudget?:GraphBudget}={}){
 const before=await lstat(file);if(!before.isFile()||before.isSymbolicLink())throw Error('INVALID_BACKUP_SOURCE');
 const db=new DatabaseSync(file,{readOnly:true,allowExtension:false});let originals=0,images=0,missing=0;
 try{
  const version=options.schemaVersion??migrations.at(-1)!.version,tables=validateSnapshotSchema(db,version,options.graphBudget),counts:Record<string,number>={};for(const table of Object.keys(exportTableInventory).filter(t=>tables.has(t))){const n=Number(db.prepare('SELECT count(*) n FROM '+table).get()!.n);if(!Number.isSafeInteger(n)||n<0)throw Error('BACKUP_DATABASE_INVALID');counts[table]=n;}
  validateBackupDeliveries(db);
  for(const table of ['spec_revisions','instruction_revisions'].filter(t=>tables.has(t)))for(const row of db.prepare('SELECT body,sha256 FROM '+table).iterate()){if(createHash('sha256').update(String(row.body)).digest('hex')!==row.sha256)checksum();originals++;}
  for(const [table,column]of [['context_snapshots','content'],['completions','record'],['parent_closures','record'],['confirmations','record'],['decisions','record'],['delivery_reports','record']] as const)if(tables.has(table)){const hasHash=db.prepare('PRAGMA table_info('+table+')').all().some(c=>c.name==='sha256');for(const row of db.prepare('SELECT '+column+' value,'+(hasHash?'sha256':'NULL sha256')+' FROM '+table).iterate()){if(row.sha256===null){missing++;continue;}if(contentHash(JSON.parse(String(row.value)))!==row.sha256)checksum();originals++;}}
  if(tables.has('spec_import_sources'))for(const row of db.prepare('SELECT record FROM spec_import_sources').iterate()){const r=JSON.parse(String(row.record));if(createHash('sha256').update(r.body).digest('hex')!==r.sha256||createHash('sha256').update(r.body.replace(/\r\n?/g,'\n')).digest('hex')!==r.normalized_sha256)checksum();originals++;}
  if(tables.has('tool_manifest_revisions'))for(const row of db.prepare('SELECT entries,sha256 FROM tool_manifest_revisions').iterate()){if(contentHash(JSON.parse(String(row.entries)))!==row.sha256)checksum();originals++;}
  if(tables.has('attachments'))for(const row of db.prepare('SELECT id,record,length(content) size FROM attachments').iterate()){
   const metadata=JSON.parse(String(row.record));if(!Number.isSafeInteger(row.size)||Number(row.size)<1||Number(row.size)>10*1024*1024||row.size!==metadata.byte_length)checksum();
   const bytes=Buffer.from(db.prepare('SELECT content FROM attachments WHERE id=?').get(String(row.id))!.content as Uint8Array);if(createHash('sha256').update(bytes).digest('hex')!==metadata.sha256)checksum();
   let decoded:Row;try{decoded=await validateImage(bytes,metadata.media_type);}catch{throw Error('BACKUP_IMAGE_INVALID');}if(['sha256','byte_length','width','height','frames'].some(k=>decoded[k]!==metadata[k]))checksum();images++;
  }
  const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);const after=await lstat(file);if(after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ino!==before.ino||after.dev!==before.dev)throw Error('BACKUP_SOURCE_CHANGED');
  return {schema_version:version,byte_length:after.size,sha256:hash.digest('hex'),table_counts:counts,attachments_checked:images,originals_checked:originals,legacy_checksums_unavailable:missing};
 }finally{db.close();}
}
