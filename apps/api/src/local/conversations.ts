import {randomBytes} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {CommandError,digest,reject} from './commands.ts';
import {pageQuery,stablePage} from './page.ts';
import {createConversationStore} from './codex/projection.ts';
const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};
export function registerConversations(app:FastifyInstance,store:Store,clock:()=>number){
 const {db,identity}=store,projection=createConversationStore(store,clock);
 for(const row of db.prepare('SELECT DISTINCT connection_id FROM managed_threads').all())projection.disconnect(String(row.connection_id));
 function session(id:string){const row=db.prepare('SELECT s.record FROM collaboration_sessions s JOIN projects p ON p.id=s.project_id WHERE s.id=? AND p.workspace_id=?').get(id,identity.workspace_id);if(!row)throw new CommandError(404,'NOT_FOUND');return JSON.parse(String(row.record));}
 app.get<{Params:{id:string}}>('/sessions/:id/capabilities',{schema:{params,response:{200:{$ref:'SessionCapabilitiesResponse#'}}}},async(request,reply)=>{try{return {data:{...session(request.params.id).capabilities,empty_recovery:projection.emptyRecoveryAvailable(request.params.id)},meta:{request_id:request.id}};}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}});
 for(const [suffix,table,column,response] of [['history','conversation_messages','message_sequence','MessageListResponse'],['events','conversation_events','event_sequence','SessionEventListResponse']] as const){
 app.get<{Params:{id:string};Querystring:{limit?:string;cursor?:string;direction?:'asc'|'desc'}}>('/sessions/:id/'+suffix,{schema:{params,querystring:{...pageQuery,properties:{...pageQuery.properties,direction:{enum:['asc','desc']}}},response:{200:{$ref:response+'#'}}}},async(request,reply)=>{try{
  const s=session(request.params.id);if(!db.prepare('SELECT session_id FROM managed_threads WHERE session_id=?').get(s.id)&&!db.prepare('SELECT s.id FROM collaboration_sessions s JOIN agents a ON a.id=s.agent_id WHERE s.id=? AND s.active=0 AND a.historical_only=1').get(s.id))throw new CommandError(409,'CAPABILITY_UNAVAILABLE');const limit=Number(request.query.limit??50),direction=request.query.direction??(suffix==='history'?'desc':'asc'),orderColumn=suffix==='history'?'sort_order':'sequence',orderRevision=suffix==='history'?Number(db.prepare('SELECT order_revision FROM conversation_state WHERE session_id=?').get(s.id)?.order_revision??0):0;let last=0,upper=suffix==='history'?Number(db.prepare('SELECT max(sort_order) value FROM conversation_messages WHERE session_id=?').get(s.id)?.value??0):Number(db.prepare('SELECT '+column+' value FROM conversation_state WHERE session_id=?').get(s.id)?.value??0);if(direction==='desc')last=upper+1;
  if(request.query.cursor){const row=db.prepare('SELECT * FROM conversation_cursors WHERE token=?').get(request.query.cursor);if(!row||row.session_id!==s.id||row.kind!==suffix||Number(row.order_revision)!==orderRevision||row.direction!==direction||row.principal!==identity.owner_id||Number(row.page_limit)!==limit||Number(row.expires_at)<=clock())throw new CommandError(409,'CURSOR_EXPIRED');last=Number(row.last_sequence);upper=Number(row.upper_sequence);}
  const rows=db.prepare('SELECT '+orderColumn+' sequence,record FROM '+table+' WHERE session_id=? AND '+orderColumn+(direction==='desc'?'<':'>')+'? AND '+orderColumn+'<=? ORDER BY '+orderColumn+' '+(direction==='desc'?'DESC':'ASC')+' LIMIT ?').all(s.id,last,upper,limit+1),more=rows.length>limit;let next:string|null=null;
  if(more){db.prepare('DELETE FROM conversation_cursors WHERE expires_at<=?').run(clock());if(Number(db.prepare('SELECT count(*) n FROM conversation_cursors').get()!.n)>=1024)throw new CommandError(429,'RATE_LIMITED');const lastSequence=Number(rows[limit-1]!.sequence),saved=db.prepare('SELECT token FROM conversation_cursors WHERE session_id=? AND kind=? AND last_sequence=? AND upper_sequence=? AND page_limit=? AND principal=? AND direction=? AND order_revision=?').get(s.id,suffix,lastSequence,upper,limit,identity.owner_id,direction,orderRevision);if(saved)next=String(saved.token);else{next=randomBytes(32).toString('hex');db.prepare('INSERT INTO conversation_cursors VALUES (?,?,?,?,?,?,?,?,?,?)').run(next,s.id,suffix,lastSequence,upper,limit,clock()+900000,identity.owner_id,direction,orderRevision);}}
  return {data:rows.slice(0,limit).map(r=>({...JSON.parse(String(r.record)),...(suffix==='history'?{sort_order:Number(r.sequence)}:{})})),meta:{request_id:request.id},page:{has_more:more,next_cursor:next}};
 }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}});
 }
 // Reply outcomes remain available after the pending request has been consumed or expired.
 app.get<{Params:{id:string}}>('/sessions/:id/reply-history',{schema:{params,querystring:pageQuery,response:{200:{$ref:'ProviderReplyHistoryListResponse#'}}}},async(request,reply)=>{
  try{
   session(request.params.id);
   const records=db.prepare("SELECT e.id,e.kind,e.status,e.record,r.record request_record FROM provider_effects e JOIN provider_requests r ON e.kind='reply:'||r.id AND e.session_id=r.session_id WHERE e.session_id=? ORDER BY e.rowid DESC").all(request.params.id).map(row=>{
    const effect=JSON.parse(String(row.record)),original=JSON.parse(String(row.request_record)),input=effect.payload;
    return {id:String(row.id),etag:'"reply-'+digest(String(row.record))+'"',request_id:original.id,provider_request_id:original.provider_request_id,thread_id:original.thread_id,turn_id:original.turn_id,kind:original.kind,summary:original.summary,operation_display:original.operation_display??null,questions:original.questions??[],local_write_recorded:row.status==='accepted'||effect.receipt!=null,decision:input.decision,answers:input.answers,status:row.status==='accepted'?'unknown':String(row.status),created_at:effect.created_at,updated_at:effect.updated_at};
   });
   return stablePage(store,clock,request,'provider-reply-history:'+request.params.id,records);
  }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
 });
 app.get<{Params:{id:string}}>('/sessions/:id/requests',{schema:{params,querystring:pageQuery,response:{200:{$ref:'ProviderRequestListResponse#'}}}},async(request,reply)=>{try{session(request.params.id);return stablePage(store,clock,request,'provider-requests:'+request.params.id,projection.pending(request.params.id).map(r=>({...r,etag:r.etag??digest(JSON.stringify(r))})));}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}});
 return projection;
}
