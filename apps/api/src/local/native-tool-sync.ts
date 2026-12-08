import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {relative,isAbsolute,sep} from 'node:path';
import type {Store} from './store.ts';
import {contentHash} from './canonical.ts';
import {CommandError} from './commands.ts';
import {readGrantedFile} from './files.ts';
import {maximumToolBytes,readHttpsToolSource} from './tool-source.ts';
import type {NativeToolCache,NativeToolPin} from './native-tool-cache.ts';

export type SyncInput={project_id:string;session_id:string;manifest_revision:number;entries:NativeToolPin[];authorization:'owner_once'|'existing_project_grant'};
type Options={read?:(source:string,sessionId:string,authorize:()=>void)=>Promise<Buffer>;afterPublish?:()=>void};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
/** Durable filesystem publication; this module never runs a tool, script or turn.
 * An ambiguous operation can only inspect its original pins on reconciliation. */
export function createNativeToolSync(store:Store,cache:NativeToolCache,clock:()=>number,options:Options={}){
 const {db,identity}=store,now=()=>new Date(clock()).toISOString(),active=new Set<string>();
 function row(id:string){const value=db.prepare('SELECT n.* FROM native_tool_sync_intents n JOIN projects p ON p.id=n.project_id WHERE n.id=? AND p.workspace_id=?').get(id,identity.workspace_id);if(!value)throw new CommandError(404,'NOT_FOUND');return value;}
 function publicRecord(r:any){const {authorization:_,version:__,...dto}=r;return dto;}
 function get(id:string){return publicRecord(JSON.parse(String(row(id).record)));}
 function assertCurrent(r:any){const current=row(r.id);if(Number(current.row_version)!==r.version||current.state==='inactive')throw new CommandError(409,'TOOL_SYNC_ATTEMPT_CHANGED',{object_id:r.id});}
 function persist(r:any){const before=r.version;r.version++;r.etag=`"native-tool-sync-${r.id}-v${r.version}"`;r.updated_at=now();const changed=db.prepare('UPDATE native_tool_sync_intents SET state=?,row_version=?,updated_at=?,record=? WHERE id=? AND row_version=?').run(r.state,r.version,r.updated_at,JSON.stringify(r),r.id,before);if(changed.changes!==1)throw new CommandError(409,'TOOL_SYNC_ATTEMPT_CHANGED',{object_id:r.id});}
 // Startup fence, never a retry. The native cache may already contain the bytes.
 for(const value of db.prepare("SELECT record FROM native_tool_sync_intents WHERE state IN ('saved','downloading','published')").all()){const r=JSON.parse(String(value.record));r.state='unknown';r.error_code='TOOL_SYNC_UNKNOWN';persist(r);}
 async function read(source:string,sessionId:string,authorize:()=>void){
  if(options.read)return options.read(source,sessionId,authorize);
  if(source.startsWith('https:'))return readHttpsToolSource(source,{authorize});
  let url:URL;try{url=new URL(source);}catch{throw Error('TOOL_SOURCE_DENIED');}
  if(url.protocol!=='file:'||url.host||url.search||url.hash||url.username||url.password)throw Error('TOOL_SOURCE_DENIED');
  const s=db.prepare('SELECT record FROM collaboration_sessions WHERE id=?').get(sessionId),grantId=s?JSON.parse(String(s.record)).directory_grant_id:null,g=grantId?db.prepare('SELECT canonical_root FROM directory_grants WHERE id=? AND revoked=0').get(grantId):null;
  if(!g)throw Error('DIRECTORY_DENIED');const path=relative(String(g.canonical_root),fileURLToPath(url));
  if(!path||isAbsolute(path)||path==='..'||path.startsWith('..'+sep))throw Error('DIRECTORY_DENIED');
  authorize();const bytes=readGrantedFile(store,grantId,path,maximumToolBytes);authorize();return bytes;
 }
 function finish(r:any){
  const outcomes=r.entries.map((entry:NativeToolPin)=>{const a=cache.inspect(r.project_id,entry);if(!a)throw Error('TOOL_CACHE_MISSING');return {entry_id:entry.id,source:entry.source,expected_version:entry.version,observed_version:entry.version,expected_sha256:entry.content_sha256,observed_sha256:entry.content_sha256,download_state:'downloaded',install_state:'installed',auth_state:a.kind==='skill'?'not_required':'unknown',readiness:'unknown',observation_source:'native_observed',detail:'Pinned static content verified in the project cache. Resume the native session to check runtime readiness; MCP authorization is separate.'};});
  const id=r.id,data={id,etag:`"tool-sync-${id}"`,project_id:r.project_id,session_id:r.session_id,manifest_revision:r.manifest_revision,authorization:r.authorization,created_at:r.created_at,outcomes};
  const ownsTransaction=!db.isTransaction,before={...r};if(ownsTransaction)db.exec('BEGIN IMMEDIATE');try{
   db.prepare('INSERT OR IGNORE INTO tool_syncs VALUES (?,?,?)').run(id,r.project_id,JSON.stringify(data));
   r.state='completed';r.sync_result=data;r.error_code=null;persist(r);
   db.prepare('INSERT INTO identity_events(object_id,actor_id,action,created_at,payload) VALUES (?,?,?,?,?)').run(id,identity.owner_id,'tools.sync_attempted',now(),JSON.stringify({project_id:r.project_id,manifest_revision:r.manifest_revision,authorization:r.authorization}));
   if(ownsTransaction)db.exec('COMMIT');return publicRecord(r);
  }catch(error){if(ownsTransaction)db.exec('ROLLBACK');Object.assign(r,before);throw error;}
 }
 async function run(key:string,input:SyncInput,authorize:()=>void){
  if(!key)throw new CommandError(428,'PRECONDITION_REQUIRED');if(!uuid.test(key))throw new CommandError(400,'VALIDATION_FAILED');
  const scope=identity.workspace_id+':'+input.project_id+':'+input.session_id,hash=contentHash(input);let r:any;
  db.exec('BEGIN IMMEDIATE');try{
   authorize();const old=db.prepare('SELECT record,input_hash FROM native_tool_sync_intents WHERE scope=? AND request_key=?').get(scope,key);
   if(old){if(old.input_hash!==hash)throw new CommandError(409,'IDEMPOTENCY_KEY_REUSED');r=JSON.parse(String(old.record));db.exec('COMMIT');if(r.state==='completed')return publicRecord(r);throw new CommandError(409,r.state==='failed'?r.error_code??'TOOL_SYNC_FAILED':r.state==='inactive'?'IMPORTED_THREAD_READ_ONLY':'TOOL_SYNC_UNKNOWN',{object_id:r.id});}
   const unresolved=db.prepare("SELECT id FROM native_tool_sync_intents WHERE project_id=? AND session_id=? AND state IN ('saved','downloading','published','unknown') LIMIT 1").get(input.project_id,input.session_id);
   if(unresolved)throw new CommandError(409,'TOOL_SYNC_UNKNOWN',{object_id:String(unresolved.id)});
   const id=randomUUID();r={id,etag:`"native-tool-sync-${id}-v1"`,version:1,project_id:input.project_id,session_id:input.session_id,operation_key:key,manifest_revision:input.manifest_revision,entries:input.entries,authorization:input.authorization,state:'saved',created_at:now(),updated_at:now(),sync_result:null,error_code:null};
   db.prepare('INSERT INTO native_tool_sync_intents(id,project_id,session_id,scope,request_key,input_hash,state,created_at,updated_at,record) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,input.project_id,input.session_id,scope,key,hash,r.state,r.created_at,r.updated_at,JSON.stringify(r));db.exec('COMMIT');
  }catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error;}
  active.add(r.id);let published=false;
  try{
   r.state='downloading';persist(r);
   const check=()=>{assertCurrent(r);authorize();};
   for(const entry of input.entries){check();if(cache.inspect(input.project_id,entry)){published=true;continue;}const bytes=await read(entry.source,input.session_id,check);check();cache.publish(input.project_id,entry,bytes);published=true;}
   r.state='published';persist(r);options.afterPublish?.();authorize();return finish(r);
  }catch(error){assertCurrent(r);const code=error instanceof Error&&/^[A-Z_]{1,100}$/.test(error.message)?error.message:'TOOL_SYNC_FAILED';r.state=published?'unknown':'failed';r.error_code=code;persist(r);throw new CommandError(409,published?'TOOL_SYNC_UNKNOWN':code,{object_id:r.id});}
  finally{active.delete(r.id);}
 }
 function reconcile(id:string,etag:string){
  const value=row(id),r=JSON.parse(String(value.record));if(etag!==r.etag)throw new CommandError(412,'VERSION_MISMATCH');if(active.has(id))throw new CommandError(409,'TOOL_SYNC_IN_PROGRESS',{object_id:id});if(r.state==='completed'||r.state==='failed')return publicRecord(r);if(r.state==='inactive')throw new CommandError(409,'IMPORTED_THREAD_READ_ONLY');
  try{return finish(r);}catch(error){r.state='failed';r.error_code=error instanceof Error&&/^[A-Z_]{1,100}$/.test(error.message)?error.message:'TOOL_SYNC_FAILED';persist(r);return publicRecord(r);}
 }
 function list(projectId:string,sessionId:string){return db.prepare('SELECT id FROM native_tool_sync_intents WHERE project_id=? AND session_id=? ORDER BY rowid DESC').all(projectId,sessionId).map(value=>get(String(value.id)));}
 return {run,get,list,reconcile};
}
export type NativeToolSync=ReturnType<typeof createNativeToolSync>;
