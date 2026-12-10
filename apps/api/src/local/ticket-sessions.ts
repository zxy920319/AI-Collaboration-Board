import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {command,CommandError,reject,digest,auditIdentity} from './commands.ts';
import {stablePage,pageQuery} from './page.ts';
import {agentActor} from './agents.ts';

export function ticketSessions(store:Store){
 const {db}=store;
 function link(ticketId:string,sessionId:string,at=new Date().toISOString()){
  const valid=db.prepare('SELECT s.id FROM collaboration_sessions s JOIN tickets t ON t.project_id=s.project_id WHERE t.id=? AND s.id=? AND s.active=1').get(ticketId,sessionId);
  if(!valid)throw new CommandError(404,'NOT_FOUND');
  db.prepare('INSERT OR IGNORE INTO ticket_sessions(ticket_id,session_id,linked_at) VALUES (?,?,?)').run(ticketId,sessionId,at);
 }
 function assertParticipant(ticketId:string,sessionId:string){if(!db.prepare('SELECT 1 FROM ticket_sessions WHERE ticket_id=? AND session_id=?').get(ticketId,sessionId))throw new CommandError(403,'FORBIDDEN');}
 function list(ticketId:string){return db.prepare(`SELECT s.record,l.linked_at,
  (SELECT max(coalesce(json_extract(e.record,'$.last_report_at'),json_extract(e.record,'$.started_at'))) FROM executions e WHERE e.ticket_id=l.ticket_id AND e.session_id=l.session_id) activity_at
  FROM ticket_sessions l JOIN collaboration_sessions s ON s.id=l.session_id WHERE l.ticket_id=? ORDER BY coalesce(activity_at,l.linked_at) DESC,s.id`).all(ticketId).map(row=>{const s=JSON.parse(String(row.record));return {...s,native_session_id:s.provider==='external'&&s.automatic_binding_key?s.thread_id:null,original_cwd:s.native_cwd??null,availability:s.thread_id&&s.native_cwd?'unknown':'unavailable',unavailable_reason:s.thread_id&&s.native_cwd?null:'SESSION_METADATA_UNAVAILABLE',linked_at:String(row.linked_at),ticket_activity_at:row.activity_at??row.linked_at};});}
 return {link,list,assertParticipant};
}
export function registerTicketSessions(app:FastifyInstance,store:Store,clock:()=>number){
 const relations=ticketSessions(store);
 app.get<{Params:{id:string}}>('/tickets/:id/sessions',{schema:{params:{type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}},querystring:pageQuery,response:{200:{$ref:'TicketSessionListResponse#'}}}},async(request,reply)=>{
  try{const row=store.db.prepare('SELECT project_id FROM tickets WHERE id=?').get(request.params.id);if(!row)throw new CommandError(404,'NOT_FOUND');const actor=agentActor(request);if(actor&&!actor.projects.includes(String(row.project_id)))throw new CommandError(404,'NOT_FOUND');const items=relations.list(request.params.id);return {...stablePage(store,clock,request,'ticket-sessions:'+request.params.id,items,digest(JSON.stringify(items))),total_count:items.length};}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
 });
 app.post<{Params:{id:string};Body:{session_id:string}}>('/tickets/:id/sessions',{schema:{params:{type:'object',required:['id'],properties:{id:{type:'string',format:'uuid'}}},body:{type:'object',additionalProperties:false,required:['session_id'],properties:{session_id:{type:'string',format:'uuid'}}}}},async(request,reply)=>command(store,request,reply,201,()=>{
  const actor=agentActor(request);if(actor&&actor.sessionId!==request.body.session_id)throw new CommandError(403,'FORBIDDEN');
  relations.link(request.params.id,request.body.session_id,new Date(clock()).toISOString());const exists=store.db.prepare("SELECT 1 FROM hierarchy_events WHERE object_id=? AND action='ticket.session_linked' AND json_extract(payload,'$.target_session_id')=?").get(request.params.id,request.body.session_id);
  if(!exists){const row=store.db.prepare('SELECT project_id FROM tickets WHERE id=?').get(request.params.id)!;store.db.prepare('INSERT INTO hierarchy_events(project_id,object_id,action,actor_id,created_at,payload) VALUES (?,?,?,?,?,?)').run(String(row.project_id),request.params.id,'ticket.session_linked',actor?.id??store.identity.owner_id,new Date(clock()).toISOString(),JSON.stringify({...auditIdentity(store),target_session_id:request.body.session_id}));}
  return {id:request.body.session_id,etag:'"ticket-session-'+request.params.id+'-'+request.body.session_id+'"',ticket_id:request.params.id,session_id:request.body.session_id};
 }));
 return relations;
}
