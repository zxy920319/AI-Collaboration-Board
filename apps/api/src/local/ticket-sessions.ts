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
 function list(ticketId:string){
  const executions=db.prepare('SELECT id,session_id,record FROM executions WHERE ticket_id=? ORDER BY rowid').all(ticketId).map(row=>({id:String(row.id),sessionId:row.session_id,record:JSON.parse(String(row.record))}));
  const events=db.prepare("SELECT action,created_at,payload FROM hierarchy_events WHERE object_id=? AND (action GLOB 'execution.*' OR action GLOB 'assessment.*' OR action='ticket.session_linked' OR action='ticket.claimed')").all(ticketId).map(row=>({created_at:String(row.created_at),payload:JSON.parse(String(row.payload))}));
  return db.prepare('SELECT s.record,l.linked_at FROM ticket_sessions l JOIN collaboration_sessions s ON s.id=l.session_id WHERE l.ticket_id=?').all(ticketId).map(row=>{
   const s=JSON.parse(String(row.record)),own=executions.filter(e=>e.sessionId===s.id),ids=new Set(own.map(e=>e.id));
   const latest=own.findLast(e=>e.record.state==='active')??own.at(-1),e=latest?.record;
   const state=!e?'unknown':e.state==='active'&&e.blockage&&!e.blockage.resolved_at?'blocked':e.state;
   const times=[String(row.linked_at),...own.flatMap(({record:r})=>[r.started_at,r.last_report_at,r.ended_at,r.blockage?.blocked_at,r.blockage?.resolved_at]),...events.filter(event=>event.payload.execution_id?ids.has(event.payload.execution_id):event.payload.session_id===s.id||event.payload.target_session_id===s.id).map(event=>event.created_at)].filter((time):time is string=>typeof time==='string');
   return {...s,native_session_id:s.provider==='external'&&s.automatic_binding_key?s.thread_id:null,original_cwd:s.native_cwd??null,availability:s.thread_id&&s.native_cwd?'unknown':'unavailable',unavailable_reason:s.thread_id&&s.native_cwd?null:'SESSION_METADATA_UNAVAILABLE',linked_at:String(row.linked_at),ticket_activity_at:times.sort().at(-1)!,ticket_execution_state:state};
  }).sort((a,b)=>b.ticket_activity_at.localeCompare(a.ticket_activity_at)||a.id.localeCompare(b.id));
 }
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
