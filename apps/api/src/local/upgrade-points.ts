import {lstat,readdir,readFile,mkdir,open,link,unlink,statfs} from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {join} from 'node:path';
import {createHash,randomUUID,randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {withUpgradeLease,assertUpgradeRoot} from './upgrade-lease.ts';
import {migrations} from './store.ts';
import {contentHash} from './canonical.ts';
import {exportTableInventory} from './export-inventory.ts';
import {secureDataDirectory} from './secrets.ts';
import {createBackupStage,discardCurrentBackupStage} from './backup-staging.ts';
import {unsealBackupFile,sealBackupFile} from './backup-crypto.ts';
import {validateSnapshotFile} from './backup-validate.ts';
import {writeBackupPayload} from './backup-format.ts';
import {restorePhysicalBackup} from './backup-restore.ts';

type Location='active'|'archived';
type Selection={id:string;location:Location;etag:string};
type Options={backupKey:()=>string|Promise<string>;beforeArchiveRelease?:()=>void|Promise<void>;recoveryId?:()=>string};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const sha=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const integer=(v:unknown,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=max;
const fields=(v:any,keys:string[])=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const folder=(root:string,location:Location)=>join(root,location==='active'?'upgrade-points':'archived-upgrade-points');
const maxBytes=64*1024*1024*1024;
function selection(value:any):Selection{if(!fields(value,['id','location','etag'])||typeof value.id!=='string'||!uuid.test(value.id)||!['active','archived'].includes(value.location)||typeof value.etag!=='string'||value.etag.length>200)throw Error('INVALID_UPGRADE_POINT_OPERATION');return value;}
async function fileDigest(file:string,size:number){const info=await lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size!==size)throw Error('UPGRADE_POINT_ARCHIVE_EXISTS');const hash=createHash('sha256');let read=0;for await(const chunk of createReadStream(file)){read+=chunk.length;if(read>size)throw Error('UPGRADE_POINT_ARCHIVE_EXISTS');hash.update(chunk);}if(read!==size)throw Error('UPGRADE_POINT_ARCHIVE_EXISTS');return hash.digest('hex');}
async function existing(file:string,size:number,sha:string){try{await lstat(file);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return false;throw error;}if(await fileDigest(file,size)!==sha)throw Error('UPGRADE_POINT_ARCHIVE_EXISTS');return true;}
async function durable(file:string,bytes:Buffer){const fd=await open(file,'wx',0o600);try{await fd.writeFile(bytes);await fd.sync();}finally{await fd.close();}}
function metadata(value:any,id:string){
 if(!fields(value,['kind','file','source_owner_id','source_workspace_id','from_version','to_version','database','ciphertext_sha256','ciphertext_byte_length'])||value.kind!=='private-pre-upgrade'||value.file!=='upgrade-points/upgrade-'+id+'.acb'||typeof value.source_owner_id!=='string'||!uuid.test(value.source_owner_id)||typeof value.source_workspace_id!=='string'||!uuid.test(value.source_workspace_id)||!integer(value.from_version,migrations.length)||value.from_version<1||!integer(value.to_version,migrations.length)||value.to_version<=value.from_version||!sha(value.ciphertext_sha256)||!integer(value.ciphertext_byte_length,maxBytes)||value.ciphertext_byte_length<1)throw Error('UPGRADE_POINT_INVALID');
 const d=value.database;if(!fields(d,['schema_version','byte_length','sha256','table_counts','attachments_checked','originals_checked','legacy_checksums_unavailable'])||d.schema_version!==value.from_version||!integer(d.byte_length,maxBytes)||d.byte_length<1||!sha(d.sha256)||!d.table_counts||typeof d.table_counts!=='object'||Array.isArray(d.table_counts)||!Object.keys(d.table_counts).length||Object.keys(d.table_counts).some(k=>!Object.hasOwn(exportTableInventory,k))||Object.values(d.table_counts).some(v=>!integer(v))||!integer(d.attachments_checked)||!integer(d.originals_checked)||!integer(d.legacy_checksums_unavailable))throw Error('UPGRADE_POINT_INVALID');
 return value;
}
/** No HTTP caller or metadata field chooses a filesystem path. */
export async function withUpgradePointManager<T>(directory:string,options:Options,run:(manager:{list:(input?:{offset?:number;limit?:number})=>Promise<any>;archive:(input:Selection)=>Promise<any>;restore:(input:Selection)=>Promise<any>})=>Promise<T>):Promise<T>{
 return withUpgradeLease(directory,async assertHeld=>{
  const root=await assertUpgradeRoot(directory);
  async function readPoint(id:string,location:Location){
   if(!uuid.test(id)||!['active','archived'].includes(location))throw Error('INVALID_UPGRADE_POINT_OPERATION');
   const area=folder(root,location);await assertUpgradeRoot(area);
   const report=join(area,'upgrade-'+id+'.json'),file=join(area,'upgrade-'+id+'.acb'),r=await lstat(report,{bigint:true}),s=await lstat(file,{bigint:true});
   if(!r.isFile()||r.isSymbolicLink()||r.size>65536n||!s.isFile()||s.isSymbolicLink()||s.size>BigInt(maxBytes))throw Error('UPGRADE_POINT_INVALID');
   const raw=await readFile(report);let parsed:any;try{parsed=metadata(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)),id);}catch{throw Error('UPGRADE_POINT_INVALID');}
   if(BigInt(parsed.ciphertext_byte_length)!==s.size)throw Error('UPGRADE_POINT_INVALID');
   const etag='"upgrade-point-'+id+'-'+contentHash({location,metadata_sha256:digest(raw),device:String(s.dev),inode:String(s.ino),size:String(s.size),modified:String(s.mtimeNs)})+'"';
   return {id,location,etag,from_version:parsed.from_version,to_version:parsed.to_version,byte_length:Number(s.size),modified_at:new Date(Number(s.mtimeNs/1000000n)).toISOString(),metadata:parsed,raw,file,report};
  }
  async function list(input:{offset?:number;limit?:number}={}){
   await assertHeld();if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['offset','limit'].includes(k)))throw Error('INVALID_UPGRADE_POINT_OPERATION');
   const offset=input.offset??0,limit=input.limit??50;if(!integer(offset)||!integer(limit,100)||limit<1)throw Error('INVALID_UPGRADE_POINT_OPERATION');
   const candidates:{id:string;location:Location}[]=[],warnings:string[]=[];
   for(const location of ['active','archived'] as const){
    const area=folder(root,location);let names:string[];
    try{await assertUpgradeRoot(area);names=await readdir(area);}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')warnings.push('UPGRADE_POINT_AREA_INVALID');continue;}
    for(const name of names){const match=/^upgrade-([a-f0-9-]{36})\.(json|acb)$/.exec(name),receipt=/^archive-([a-f0-9-]{36})\.json$/.exec(name);if(match&&uuid.test(match[1]!)){if(match[2]==='json')candidates.push({id:match[1]!,location});}else if(name!=='.acb-data'&&!(location==='archived'&&receipt&&uuid.test(receipt[1]!)))warnings.push('UPGRADE_POINT_UNKNOWN_MATERIAL');}
   }
   candidates.sort((a,b)=>(a.location+':'+a.id).localeCompare(b.location+':'+b.id));const points=[];
   for(const candidate of candidates.slice(offset,offset+limit))try{const {metadata:_,raw:__,file:___,report:____,...row}=await readPoint(candidate.id,candidate.location);points.push(row);}catch{warnings.push('UPGRADE_POINT_INVALID');}
   await assertHeld();return {points,total:candidates.length,offset,has_more:offset+limit<candidates.length,warnings:[...new Set(warnings)]};
  }
  async function archive(input:Selection){
   await assertHeld();const chosen=selection(input);let source:Awaited<ReturnType<typeof readPoint>>;
   try{source=await readPoint(chosen.id,chosen.location);}catch(error){
    if((error as NodeJS.ErrnoException).code!=='ENOENT'||chosen.location!=='active')throw error;
    try{await lstat(join(folder(root,'active'),'upgrade-'+chosen.id+'.acb'));throw Error('UPGRADE_POINT_CHANGED');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
    const saved=await readPoint(chosen.id,'archived'),receipt=join(folder(root,'archived'),'archive-'+chosen.id+'.json');
    const expected=Buffer.from(JSON.stringify({version:1,id:chosen.id,source_etag:chosen.etag,ciphertext_sha256:saved.metadata.ciphertext_sha256,metadata_sha256:digest(saved.raw)}));
    if(!await existing(receipt,expected.length,digest(expected))||await fileDigest(saved.file,saved.byte_length)!==saved.metadata.ciphertext_sha256)throw Error('UPGRADE_POINT_CHANGED');
    await assertHeld();return {id:chosen.id,archived:true,already_archived:true};
   }
   if(source.etag!==chosen.etag)throw Error('UPGRADE_POINT_CHANGED');
   if(chosen.location==='archived'){if(await fileDigest(source.file,source.byte_length)!==source.metadata.ciphertext_sha256)throw Error('UPGRADE_POINT_CHECKSUM_MISMATCH');return {id:chosen.id,archived:true,already_archived:true};}
   const area=folder(root,'archived');try{await mkdir(area,{mode:0o700});secureDataDirectory(area);}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}await assertUpgradeRoot(area);
   const archivedFile=join(area,'upgrade-'+chosen.id+'.acb'),archivedReport=join(area,'upgrade-'+chosen.id+'.json'),archivedReceipt=join(area,'archive-'+chosen.id+'.json');
   const receipt=Buffer.from(JSON.stringify({version:1,id:chosen.id,source_etag:chosen.etag,ciphertext_sha256:source.metadata.ciphertext_sha256,metadata_sha256:digest(source.raw)}));
   const members=[{name:'point.acb',to:archivedFile,size:source.byte_length,sha:source.metadata.ciphertext_sha256,bytes:null},{name:'point.json',to:archivedReport,size:source.raw.length,sha:digest(source.raw),bytes:source.raw},{name:'archive.json',to:archivedReceipt,size:receipt.length,sha:digest(receipt),bytes:receipt}];
   const missing=[];for(const member of members)if(!await existing(member.to,member.size,member.sha))missing.push(member);
   let stage:string|undefined,failed=false;
   try{
    if(missing.length){
     const free=await statfs(root,{bigint:true}),required=missing.reduce((total,member)=>total+BigInt(member.size),16n*1024n*1024n);if(free.bavail*free.bsize<required)throw Error('BACKUP_SPACE_REQUIRED');
     stage=await createBackupStage(root,'upgrade',{pointId:chosen.id});
     for(const member of missing){
      const stagedFile=join(stage,member.name);
      if(member.bytes)await durable(stagedFile,member.bytes);else{
       const hash=createHash('sha256');let bytes=0;
       await pipeline(createReadStream(source.file),new Transform({transform(chunk,_,done){bytes+=chunk.length;if(bytes>source.byte_length){done(Error('UPGRADE_POINT_CHECKSUM_MISMATCH'));return;}hash.update(chunk);done(null,chunk);},flush(done){done(bytes===source.byte_length&&hash.digest('hex')===source.metadata.ciphertext_sha256?undefined:Error('UPGRADE_POINT_CHECKSUM_MISMATCH'));}}),createWriteStream(stagedFile,{flags:'wx',mode:0o600}));
       const fd=await open(stagedFile,'r+');try{await fd.sync();}finally{await fd.close();}
      }
     }
     await assertHeld();if((await readPoint(chosen.id,'active')).etag!==chosen.etag)throw Error('UPGRADE_POINT_CHANGED');await assertUpgradeRoot(area);
     for(const member of missing){
      try{await link(join(stage,member.name),member.to);}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
      if(!await existing(member.to,member.size,member.sha))throw Error('UPGRADE_POINT_ARCHIVE_EXISTS');
     }
    }
    await options.beforeArchiveRelease?.();await assertHeld();
    if(await fileDigest(source.file,source.byte_length)!==source.metadata.ciphertext_sha256)throw Error('UPGRADE_POINT_CHECKSUM_MISMATCH');
    await assertUpgradeRoot(area);for(const member of members)if(!await existing(member.to,member.size,member.sha))throw Error('UPGRADE_POINT_ARCHIVE_EXISTS');
    await assertHeld();if((await readPoint(chosen.id,'active')).etag!==chosen.etag)throw Error('UPGRADE_POINT_CHANGED');
    await unlink(source.file);await unlink(source.report);await assertHeld();return {id:chosen.id,archived:true,already_archived:false};
   }catch(error){failed=true;throw error;}finally{if(stage)try{await discardCurrentBackupStage(stage,'upgrade');}catch(error){if(!failed)throw error;}}
  }
  async function restore(input:Selection){
   await assertHeld();const chosen=selection(input),source=await readPoint(chosen.id,chosen.location);
   if(source.etag!==chosen.etag)throw Error('UPGRADE_POINT_CHANGED');
   const id=options.recoveryId?.()??randomUUID();if(typeof id!=='string'||!uuid.test(id))throw Error('INVALID_UPGRADE_POINT_OPERATION');
   const recoveredFolder='recovered-'+id,target=join(root,recoveredFolder);
   try{await lstat(target);throw Error('BACKUP_TARGET_EXISTS');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
   if((await readdir(root)).filter(name=>/^recovered-[a-f0-9-]{36}$/.test(name)).length>=100)throw Error('BACKUP_RECOVERY_LIMIT');
   if(await fileDigest(source.file,source.byte_length)!==source.metadata.ciphertext_sha256)throw Error('UPGRADE_POINT_CHECKSUM_MISMATCH');
   const free=await statfs(root,{bigint:true});if(free.bavail*free.bsize<BigInt(source.byte_length)*8n+32n*1024n*1024n)throw Error('BACKUP_SPACE_REQUIRED');
   async function assertSelected(){await assertHeld();if((await readPoint(chosen.id,chosen.location)).etag!==chosen.etag)throw Error('UPGRADE_POINT_CHANGED');}
   const key=await options.backupKey();await assertSelected();
   const stage=await createBackupStage(root,'restore',{pointId:chosen.id});let failed=false;
   try{
    const database=join(stage,'before.sqlite'),payload=join(stage,'payload.bin'),portable=join(stage,'portable.acb');
    await unsealBackupFile(source.file,database,key);await assertSelected();
    const descriptor=await validateSnapshotFile(database,{schemaVersion:source.metadata.from_version});
    if(contentHash(descriptor)!==contentHash(source.metadata.database))throw Error('UPGRADE_POINT_CHECKSUM_MISMATCH');
    const check=new DatabaseSync(database,{readOnly:true,allowExtension:false});try{const identity=check.prepare('SELECT owner_id,workspace_id FROM local_identity WHERE singleton=1').get();if(identity?.owner_id!==source.metadata.source_owner_id||identity?.workspace_id!==source.metadata.source_workspace_id)throw Error('UPGRADE_POINT_IDENTITY_MISMATCH');}finally{check.close();}
    // Private upgrade points never captured native drafts. Preserve the current original separately.
    const drafts=Buffer.from(JSON.stringify({owner:source.metadata.source_owner_id,drafts:{}})),password=randomBytes(32).toString('hex');
    await writeBackupPayload(database,descriptor,drafts,payload,{backupId:chosen.id});await sealBackupFile(payload,portable,password);await assertSelected();
    const report=await restorePhysicalBackup(portable,root,target,password,{assertAllowed:assertSelected});
    return {folder:recoveredFolder,report,draft_policy:'database_only_original_drafts_unchanged'};
   }catch(error){failed=true;throw error;}finally{try{await discardCurrentBackupStage(stage,'restore');}catch(error){if(!failed)throw error;}}
  }
  return run({list,archive,restore});
 });
}
