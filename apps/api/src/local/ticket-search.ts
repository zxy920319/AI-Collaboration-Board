import type {Store} from './store.ts';
export const fold=(value:string)=>value.normalize('NFKC').toLowerCase();
function revision(store:Store,projectId:string){
 const row=store.db.prepare('SELECT s.sequence,e.id FROM project_activity_state s JOIN project_activity e ON e.project_id=s.project_id AND e.sequence=s.sequence WHERE s.project_id=?').get(projectId);
 return row?{token:String(row.sequence)+':'+String(row.id),sequence:Number(row.sequence),id:String(row.id)}:{token:'0',sequence:0,id:null};
}
/** An immutable event ID also distinguishes rolled-back/reused sequence numbers. */
export const metadataRevision=(store:Store,projectId:string)=>revision(store,projectId).token;
type Entry={text:[string,string,string];bytes:number};
type Index={revision:ReturnType<typeof revision>;entries:Map<string,Entry>|null;bytes:number};
type Options={maxBytes?:number;maxProjects?:number;maxEvents?:number};
/** The cache never stores credentials or visibility decisions; each route still authorizes and scopes results. */
export function createTicketSearcher({maxBytes=64*1024*1024,maxProjects=20,maxEvents=1000}:Options={}){
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>64*1024*1024||!Number.isSafeInteger(maxProjects)||maxProjects<1||maxProjects>20||!Number.isSafeInteger(maxEvents)||maxEvents<1||maxEvents>1000)throw Error('INVALID_SEARCH_CACHE_OPTIONS');
 const stores=new WeakMap<Store,Map<string,Index>>();
 const entry=(id:string,row:Record<string,unknown>):Entry=>{const text:[string,string,string]=[fold(String(row.title??'')),fold(String(row.body??'')),fold(String(row.key??''))];return {text,bytes:128+2*(id.length+text.reduce((n,value)=>n+value.length,0))};};
 function build(store:Store,projectId:string,current:ReturnType<typeof revision>):Index{
  const entries=new Map<string,Entry>();let bytes=0;
  for(const row of store.db.prepare("SELECT id,ticket_title title,ticket_key key,json_extract(record,'$.definition.description') body FROM tickets WHERE project_id=?").iterate(projectId)){
   const id=String(row.id),value=entry(id,row);bytes+=value.bytes;
   if(bytes>maxBytes)return {revision:current,entries:null,bytes:0};
   entries.set(id,value);
  }
  return {revision:current,entries,bytes};
 }
 function refresh(store:Store,projectId:string,saved:Index,current:ReturnType<typeof revision>):Index{
  if(saved.revision.token===current.token)return saved;
  const bridge=saved.revision.sequence?store.db.prepare('SELECT id FROM project_activity WHERE project_id=? AND sequence=?').get(projectId,saved.revision.sequence):null;
  if(!saved.entries||current.sequence<saved.revision.sequence||saved.revision.sequence&&bridge?.id!==saved.revision.id)return build(store,projectId,current);
  const events=store.db.prepare('SELECT object_type,object_id FROM project_activity WHERE project_id=? AND sequence>? AND sequence<=? ORDER BY sequence LIMIT ?').all(projectId,saved.revision.sequence,current.sequence,maxEvents+1);
  if(events.length>maxEvents)return build(store,projectId,current);
  const changed=new Set(events.filter(e=>e.object_type==='ticket').map(e=>String(e.object_id)));
  const read=store.db.prepare("SELECT ticket_title title,ticket_key key,json_extract(record,'$.definition.description') body FROM tickets WHERE id=? AND project_id=?");
  for(const id of changed){
   const row=read.get(id,projectId),previous=saved.entries.get(id);if(previous)saved.bytes-=previous.bytes;
   if(!row){saved.entries.delete(id);continue;}
   const value=entry(id,row);saved.bytes+=value.bytes;
   if(saved.bytes>maxBytes)return {revision:current,entries:null,bytes:0};
   saved.entries.set(id,value);
  }
  saved.revision=current;return saved;
 }
 return function searchTicketIds(store:Store,projectId:string,query?:string):Set<string>|null{
  const raw=query?.trim();if(!raw)return null;const text=fold(raw),current=revision(store,projectId);
  let cache=stores.get(store);if(!cache){cache=new Map();stores.set(store,cache);}
  const previous=cache.get(projectId);let index=previous?refresh(store,projectId,previous,current):build(store,projectId,current);
  // Physical deletion has no activity event. Validate membership before trusting the text index.
  if(index.entries&&Number(store.db.prepare('SELECT count(*) n FROM tickets WHERE project_id=?').get(projectId)!.n)!==index.entries.size)index=build(store,projectId,current);
  cache.delete(projectId);cache.set(projectId,index);
  let bytes=[...cache.values()].reduce((sum,value)=>sum+value.bytes,0);
  while(cache.size>maxProjects||bytes>maxBytes){const key=cache.keys().next().value!,value=cache.get(key)!;cache.delete(key);bytes-=value.bytes;}
  if(!index.entries){
   // Large bodies retain exact matching without making the in-memory cache unbounded.
   const rows=store.db.prepare("SELECT id FROM tickets WHERE project_id=? AND (instr(acb_fold(ticket_title),?)>0 OR instr(acb_fold(json_extract(record,'$.definition.description')),?)>0 OR instr(acb_fold(ticket_key),?)>0)").all(projectId,text,text,text);
   return new Set(rows.map(row=>String(row.id)));
  }
  const ids=new Set<string>();for(const [id,value] of index.entries)if(value.text.some(field=>field.includes(text)))ids.add(id);return ids;
 };
}
export const searchTicketIds=createTicketSearcher();
