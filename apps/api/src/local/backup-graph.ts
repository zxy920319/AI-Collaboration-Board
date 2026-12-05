import type {DatabaseSync} from 'node:sqlite';

type Vertex={project:string;parent:string|null;edges:string[]};
const invalid=()=>{throw Error('BACKUP_GRAPH_INVALID');};
/** Load adjacency only, never document bodies, image bytes or full historical bundles. */
export function validateBackupGraph(db:DatabaseSync){
 const nodes=new Map<string,Vertex>(),tickets=new Map<string,Vertex>();
 for(const r of db.prepare('SELECT id,project_id,parent_id FROM nodes').iterate())nodes.set(String(r.id),{project:String(r.project_id),parent:r.parent_id===null?null:String(r.parent_id),edges:r.parent_id===null?[]:[String(r.parent_id)]});
 for(const r of db.prepare("SELECT id,project_id,parent_ticket_id,json_extract(record,'$.definition.depends_on_ids') dependencies,json_extract(record,'$.definition.spec_ids') specs FROM tickets").iterate()){
  let edges:any,specs:any;try{edges=JSON.parse(String(r.dependencies));specs=JSON.parse(String(r.specs));}catch{invalid();}if(!Array.isArray(edges)||!Array.isArray(specs)||edges.some(e=>typeof e!=='string')||new Set(edges).size!==edges.length)invalid();
  for(const id of specs){const spec=db.prepare('SELECT project_id FROM specs WHERE id=?').get(id);if(!spec||spec.project_id!==r.project_id)invalid();}
  tickets.set(String(r.id),{project:String(r.project_id),parent:r.parent_ticket_id===null?null:String(r.parent_ticket_id),edges});
 }
 function acyclic(graph:Map<string,Vertex>,parentsOnly=false){
  const states=new Map<string,number>();
  for(const id of graph.keys()){
   if(states.get(id)===2)continue;const stack:{id:string;leaving:boolean}[]=[{id,leaving:false}];
   while(stack.length){const step=stack.pop()!;if(step.leaving){states.set(step.id,2);continue;}if(states.get(step.id)===1)invalid();if(states.get(step.id)===2)continue;states.set(step.id,1);stack.push({id:step.id,leaving:true});const v=graph.get(step.id)!;
    for(const edge of parentsOnly?v.parent?[v.parent]:[]:v.edges){const target=graph.get(edge);if(!target||target.project!==v.project)invalid();stack.push({id:edge,leaving:false});}
   }
  }
 }
 acyclic(nodes);acyclic(tickets,true);
 // Parent completion waits for descendants, so descendant-to-ancestor dependencies also form a cycle.
 for(const [id,v]of tickets)if(v.parent){const parent=tickets.get(v.parent);if(!parent||parent.project!==v.project)invalid();parent!.edges.push(id);}
 acyclic(tickets);
}
