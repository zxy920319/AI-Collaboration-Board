import {createHash} from 'node:crypto';
import type {Store} from './store.ts';
import type {ExportPayload} from './export-read.ts';
import {canonicalJSON,contentHash} from './canonical.ts';
import {CommandError} from './commands.ts';
import {validateImage} from './image.ts';
import {exportTableInventory} from './export-inventory.ts';
import {validateImportGraph} from './import-graph.ts';
import {logicalBundleMaximumBytes} from './recovery-limits.ts';
export type ImportBundle={schema_version:2;exported_at:string;manifest:{collection:string;count:number;sha256:string}[];payload:ExportPayload};
const invalid=(field:string):never=>{throw new CommandError(422,'VALIDATION_FAILED',{field:field.slice(0,200)});};
const mismatch=(field:string):never=>{throw new CommandError(422,'CHECKSUM_MISMATCH',{field:field.slice(0,200)});};
/** Body shape is validated by the same strict graph before this pure semantic preflight. */
export async function validateImportBundle(bundle:ImportBundle){
 let encoded:string;try{encoded=canonicalJSON(bundle);}catch{invalid('import_bundle.canonical_json');}
 if(Buffer.byteLength(encoded!,'utf8')>logicalBundleMaximumBytes)throw new CommandError(413,'PAYLOAD_TOO_LARGE');
 const names=Object.keys(bundle.payload),seen=new Set<string>();let count=0;
 for(const entry of bundle.manifest){if(seen.has(entry.collection)||!names.includes(entry.collection))mismatch('manifest.collection');seen.add(entry.collection);const rows=bundle.payload[entry.collection]!;if(rows.length!==entry.count||contentHash(rows)!==entry.sha256)mismatch('manifest.'+entry.collection);count+=rows.length;}
 if(seen.size!==names.length)mismatch('manifest.collections');if(count>100000)throw new CommandError(413,'PAYLOAD_TOO_LARGE');
 const graph=validateImportGraph(bundle.payload),metadata=new Map(bundle.payload.attachments!.map(row=>[row.id,row])),images=new Map<string,Buffer>();
 for(const blob of bundle.payload.attachment_blobs!){
  if(images.has(blob.attachment_id)||!metadata.has(blob.attachment_id))invalid('attachment_blobs.id');const record=metadata.get(blob.attachment_id)!;
  if(typeof blob.content_base64!=='string'||blob.content_base64.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(blob.content_base64))mismatch('attachment_blobs.base64');
  const bytes=Buffer.from(blob.content_base64,'base64');if(bytes.toString('base64')!==blob.content_base64||bytes.length!==record.byte_length)mismatch('attachment_blobs.byte_length');const sha=createHash('sha256').update(bytes).digest('hex');if(sha!==blob.sha256||sha!==record.sha256)mismatch('attachment_blobs.sha256');
  const decoded=await validateImage(bytes,record.media_type);if(['width','height','frames','byte_length','sha256'].some(key=>(decoded as any)[key]!==record[key]))mismatch('attachment_blobs.image');images.set(blob.attachment_id,bytes);
 }
 if(images.size!==metadata.size)invalid('attachment_blobs.missing');
 return {bundle,graph,images,hash:contentHash(bundle),objectCount:count};
}
/** A bootstrap identity/login may exist; business objects and effective native grants may not. */
export function importTargetEmpty(store:Store){
 for(const [table,policy]of Object.entries(exportTableInventory)){
  if(table==='local_identity'||!policy.collections.length&&table!=='directory_grants'&&table!=='managed_threads'&&table!=='workspace_claims')continue;
  if(table==='idempotency'){
   // Only this owner's exact locale-setting scope is UI state rather than business history.
   const preferenceScope=`${store.identity.workspace_id}:${store.identity.owner_id}:PATCH:/api/v1/local/preferences`;
   if(store.db.prepare('SELECT 1 n FROM idempotency WHERE scope<>? LIMIT 1').get(preferenceScope))return false;
   continue;
  }
  if(store.db.prepare('SELECT 1 n FROM '+table+' LIMIT 1').get())return false;
 }
 return true;
}
