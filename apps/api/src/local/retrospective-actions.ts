import {randomUUID} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import type {registerCandidates} from './candidates.ts';
import type {registerHierarchy,Card,Definition} from './hierarchy.ts';
import {command,CommandError,match} from './commands.ts';
import {contentHash} from './canonical.ts';

type Input={candidate_id:string;action_key:string;parent_ticket_id:string|null;node_id:string|null;title:string;type:Card['type'];definition:Definition;priority:Card['priority'];completion_gate:Card['completion_gate'];tags?:string[]};
const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};
export function registerRetrospectiveActions(app:FastifyInstance,store:Store,clock:()=>number,h:ReturnType<typeof registerHierarchy>,candidates:ReturnType<typeof registerCandidates>){
 const {db,identity}=store;
 app.post<{Params:{id:string};Body:Input}>('/retrospectives/:id/actions',{schema:{params,body:{$ref:'CandidateActionCreate#'},response:{201:{$ref:'TicketResponse#'}}}},async(request,reply)=>command(store,request,reply,201,()=>{
  candidates.owner(request);
  const input=request.body,c=candidates.find(input.candidate_id),row=db.prepare('SELECT record,project_id FROM retrospectives WHERE id=?').get(request.params.id);
  if(!row||row.project_id!==c.project_id||c.source.retro_id!==request.params.id)throw new CommandError(404,'NOT_FOUND');candidates.project(c.project_id,true);
  const source=JSON.parse(String(row.record)),{action_key:_,...meaning}=input,inputHash=contentHash(meaning);
  const previous=db.prepare('SELECT action_key,input_hash,ticket_id FROM retrospective_action_links WHERE (retro_id=? AND action_key=?) OR candidate_id=?').all(source.id,input.action_key,c.id);
  if(previous.length){if(previous.some(p=>p.input_hash!==inputHash))throw new CommandError(409,'ACTION_KEY_REUSED');if(previous.some(p=>p.action_key!==input.action_key))throw new CommandError(409,'ACTION_KEY_CHANGED',{object_id:String(previous[0]!.ticket_id)});return h.cardById(String(previous[0]!.ticket_id));}
  match(request,c.etag);if(c.state!=='approved'||c.approval?.classification!=='improvement')throw new CommandError(409,'CANDIDATE_NOT_APPROVED');
  const all=h.cards(c.project_id),nodes=h.nodes(c.project_id),parent=input.parent_ticket_id?all.get(input.parent_ticket_id):null;
  if(input.parent_ticket_id&&!parent)throw new CommandError(404,'NOT_FOUND');
  let valid=!source.ticket_id&&!source.node_id;
  if(source.ticket_id){let current=parent;const seen=new Set<string>();while(current){if(seen.has(current.id))throw new CommandError(409,'DEPENDENCY_CYCLE');seen.add(current.id);if(current.id===source.ticket_id){valid=true;break;}current=current.parent_ticket_id?all.get(current.parent_ticket_id)??null:null;}}
  else if(source.node_id){let id=parent?.node_id??input.node_id;const seen=new Set<string>();while(id){if(seen.has(id))throw new CommandError(409,'DEPENDENCY_CYCLE');seen.add(id);if(id===source.node_id){valid=true;break;}const node=nodes.get(id);if(!node)throw new CommandError(404,'NOT_FOUND');id=node.parent_id;}}
  if(!valid)throw new CommandError(422,'INVALID_SCOPE');
  const ticket=h.createTicket(c.project_id,{parent_ticket_id:input.parent_ticket_id,node_id:input.node_id,title:input.title,type:input.type,definition:input.definition,priority:input.priority,completion_gate:input.completion_gate,tags:input.tags??[]});
  const id=randomUUID(),at=new Date(clock()).toISOString(),link={id,etag:'"retro-action-'+id+'"',project_id:c.project_id,retro_id:source.id,candidate_id:c.id,candidate_revision:c.revision,action_key:input.action_key,ticket_id:ticket.id,parent_ticket_id:ticket.parent_ticket_id,node_id:ticket.node_id,actor_id:identity.owner_id,created_at:at};
  db.prepare('INSERT INTO retrospective_action_links VALUES(?,?,?,?,?,?,?,?)').run(id,c.project_id,source.id,c.id,input.action_key,inputHash,ticket.id,JSON.stringify(link));
  c.implementation={...c.implementation,status:'ticket_created',ticket_id:ticket.id,receipt:'Owner explicitly confirmed ordinary improvement scope and definition.',actor_id:identity.owner_id,recorded_at:at};candidates.save(c);
  return ticket;
 }));
}
