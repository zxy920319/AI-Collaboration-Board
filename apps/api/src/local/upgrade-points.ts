import {lstat,readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {withUpgradeLease,assertUpgradeRoot} from './upgrade-lease.ts';
import {migrations} from './store.ts';
import {contentHash} from './canonical.ts';
import {exportTableInventory} from './export-inventory.ts';

type Location='active'|'archived';
type Selection={id:string;location:Location;etag:string};
type Options={backupKey:()=>string|Promise<string>};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const sha=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const integer=(v:unknown,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=max;
const fields=(v:any,keys:string[])=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const folder=(root:string,location:Location)=>join(root,location==='active'?'upgrade-points':'archived-upgrade-points');
const maxBytes=64*1024*1024*1024;
function metadata(value:any,id:string){
 if(!fields(value,['kind','file','source_owner_id','source_workspace_id','from_version','to_version','database','ciphertext_sha256','ciphertext_byte_length'])||value.kind!=='private-pre-upgrade'||value.file!=='upgrade-points/upgrade-'+id+'.acb'||typeof value.source_owner_id!=='string'||!uuid.test(value.source_owner_id)||typeof value.source_workspace_id!=='string'||!uuid.test(value.source_workspace_id)||!integer(value.from_version,migrations.length)||value.from_version<1||!integer(value.to_version,migrations.length)||value.to_version<=value.from_version||!sha(value.ciphertext_sha256)||!integer(value.ciphertext_byte_length,maxBytes)||value.ciphertext_byte_length<1)throw Error('UPGRADE_POINT_INVALID');
 const d=value.database;if(!fields(d,['schema_version','byte_length','sha256','table_counts','attachments_checked','originals_checked','legacy_checksums_unavailable'])||d.schema_version!==value.from_version||!integer(d.byte_length,maxBytes)||d.byte_length<1||!sha(d.sha256)||!d.table_counts||typeof d.table_counts!=='object'||Array.isArray(d.table_counts)||!Object.keys(d.table_counts).length||Object.keys(d.table_counts).some(k=>!Object.hasOwn(exportTableInventory,k))||Object.values(d.table_counts).some(v=>!integer(v))||!integer(d.attachments_checked)||!integer(d.originals_checked)||!integer(d.legacy_checksums_unavailable))throw Error('UPGRADE_POINT_INVALID');
 return value;
}
/** No HTTP caller or metadata field chooses a filesystem path. */
export async function withUpgradePointManager<T>(directory:string,_options:Options,run:(manager:{list:(input?:{offset?:number;limit?:number})=>Promise<any>})=>Promise<T>):Promise<T>{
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
    try{await assertUpgradeRoot(area);names=await readdir(area);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')continue;throw error;}
    for(const name of names){const match=/^upgrade-([a-f0-9-]{36})\.(json|acb)$/.exec(name);if(match&&uuid.test(match[1]!)){if(match[2]==='json')candidates.push({id:match[1]!,location});}else if(name!=='.acb-data')warnings.push('UPGRADE_POINT_UNKNOWN_MATERIAL');}
   }
   candidates.sort((a,b)=>(a.location+':'+a.id).localeCompare(b.location+':'+b.id));const points=[];
   for(const candidate of candidates.slice(offset,offset+limit))try{const {metadata:_,raw:__,file:___,report:____,...row}=await readPoint(candidate.id,candidate.location);points.push(row);}catch{warnings.push('UPGRADE_POINT_INVALID');}
   await assertHeld();return {points,total:candidates.length,offset,has_more:offset+limit<candidates.length,warnings:[...new Set(warnings)]};
  }
  return run({list});
 });
}
