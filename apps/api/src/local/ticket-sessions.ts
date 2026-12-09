import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {CommandError,reject} from './commands.ts';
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
  FROM ticket_sessions l JOIN collaboration_sessions s ON s.id=l.session_id WHERE l.ticket_id=? ORDER BY coalesce(activity_at,l.linked_at) DESC,s.id`).all(ticketId).map(row=>{const s=JSON.parse(String(row.record));return {...s,linked_at:String(row.linked_at),ticket_activity_at:row.activity_at??row.linked_at};});}
 return {link,list,assertParticipant};
}
export function registerTicketSessions(app:FastifyInstance,store:Store,clock:()=>number){
 const relations=ticketSessions(store);
 app.get<{Params:{id:string}}>('/tickets/:id/sessions',{schema:{params:{type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}},querystring:pageQuery,response:{200:{$ref:'TicketSessionListResponse#'}}}},async(request,reply)=>{
  try{const row=store.db.prepare('SELECT project_id FROM tickets WHERE id=?').get(request.params.id);if(!row)throw new CommandError(404,'NOT_FOUND');const actor=agentActor(request);if(actor&&!actor.projects.includes(String(row.project_id)))throw new CommandError(404,'NOT_FOUND');return stablePage(store,clock,request,'ticket-sessions:'+request.params.id,relations.list(request.params.id));}catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
 });
 return relations;
}
