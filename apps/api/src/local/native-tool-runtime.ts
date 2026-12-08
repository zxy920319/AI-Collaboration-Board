import {mcpCredentialScope} from './mcp-credential.ts';
import type {Store} from './store.ts';
import type {NativeToolCache,NativeToolPin} from './native-tool-cache.ts';
import type {NativeToolSync} from './native-tool-sync.ts';
import {contentHash} from './canonical.ts';
import {CommandError} from './commands.ts';

type Session={id:string;project_id:string;thread_id?:string|null};
/** Internal native adapter: no browser path/config or session report can populate
 * a selected capability root. Only completed exact owner-authorized pins qualify. */
export function createNativeToolRuntime(store:Store,cache:NativeToolCache,_sync:NativeToolSync){
 const {db}=store,loaded=new Map<string,{thread:string;connection:string;signature:string}>();
 function selection(s:Session){
  const project=db.prepare('SELECT tool_manifest,tool_manifest_revision FROM projects WHERE id=? AND workspace_id=?').get(s.project_id,store.identity.workspace_id);if(!project)throw new CommandError(404,'NOT_FOUND');
  const entries=JSON.parse(String(project.tool_manifest)) as (NativeToolPin&{adapters:string[]})[],revision=Number(project.tool_manifest_revision),pins:NativeToolPin[]=[];
  const receipts=db.prepare("SELECT record FROM native_tool_sync_intents WHERE project_id=? AND state='completed' ORDER BY rowid DESC").all(s.project_id).map(row=>JSON.parse(String(row.record)));
  const granted=db.prepare('SELECT entry_ids FROM tool_sync_grants WHERE project_id=? AND manifest_revision=? AND revoked=0').all(s.project_id,revision).flatMap(row=>JSON.parse(String(row.entry_ids)) as string[]);
  for(const entry of entries.filter(e=>e.adapters.includes('codex'))){const receipt=receipts.find(r=>r.manifest_revision===revision&&r.entries.some((e:NativeToolPin)=>contentHash(e)===contentHash(entry))&&(r.authorization==='owner_once'||granted.includes(entry.id)));if(receipt){if(!cache.inspect(s.project_id,entry))throw new CommandError(409,'TOOL_CACHE_MISSING');pins.push(entry);}}
  return {pins,revision,signature:contentHash({revision,entries,pins})};
 }
 function describe(s:Session,threadId:string|null){
  const selected=selection(s),marker=db.prepare('SELECT thread_id,had_tools FROM native_tool_thread_roots WHERE session_id=?').get(s.id),hasRoot=!threadId||marker?.thread_id===threadId;
  if(!hasRoot&&selected.pins.some(p=>p.kind==='skill'))throw new CommandError(409,'TOOL_THREAD_REBIND_REQUIRED');
  return {...selected,hasRoot,needsRefresh:!!threadId&&(selected.pins.length>0||marker?.thread_id===threadId&&!!marker.had_tools)};
 }
 function prepare(s:Session,threadId:string|null){
  const selected=describe(s,threadId);
  const runtime=cache.prepare(s.project_id,s.id,selected.pins);
  const mcpDefinitions=selected.pins.flatMap(pin=>{const a=cache.inspect(s.project_id,pin);return a?.kind==='mcp'?[{...a,credentialScope:mcpCredentialScope(s.project_id,s.id,selected.revision,pin.id,pin.content_sha256,a.url)}]:[];});
  return {...runtime,...selected,mcpDefinitions,mcpOrigins:{} as Record<string,string>,config:{mcp_servers:{} as Record<string,{url:string;startup_timeout_sec:number}>,'features.executor_capability_discovery':true,'skills.include_instructions':true},selectedCapabilityRoots:[{id:'acb-project-tools',location:{type:'environment',environmentId:'local',path:runtime.root}}]};
 }
 function validate(s:Session,prepared:ReturnType<typeof prepare>){if(selection(s).signature!==prepared.signature)throw new CommandError(409,'TOOL_CONTEXT_CHANGED');cache.verifyRuntime(s.project_id,s.id,prepared.pins);}
 function bound(s:Session,thread:string,connection:string,prepared:ReturnType<typeof prepare>,isNew:boolean){validate(s,prepared);if(isNew||prepared.hasRoot)db.prepare('INSERT INTO native_tool_thread_roots VALUES (?,?,?) ON CONFLICT(session_id) DO UPDATE SET thread_id=excluded.thread_id,had_tools=excluded.had_tools').run(s.id,thread,prepared.pins.length?1:0);loaded.set(s.id,{thread,connection,signature:prepared.signature});}
 function assert(s:Session,connection:string|null){const selected=selection(s),value=loaded.get(s.id);if(!value||value.connection!==connection||value.thread!==s.thread_id||value.signature!==selected.signature)throw new CommandError(409,'TOOL_CONTEXT_CHANGED');cache.verifyRuntime(s.project_id,s.id,selected.pins);}
 function current(s:Session){const value=loaded.get(s.id);try{if(!value)return false;assert(s,value.connection);return true;}catch{return false;}}
 return {prepare,bound,assert,selection,describe,current,validate,unload:(id:string)=>loaded.delete(id),invalidate:()=>loaded.clear()};
}
export type NativeToolRuntime=ReturnType<typeof createNativeToolRuntime>;
