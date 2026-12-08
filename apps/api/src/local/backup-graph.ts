import type {DatabaseSync} from 'node:sqlite';

type Vertex={project:string;parent:string|null;edges:string[]};
export type GraphBudget={vertices:number;edges:number};
const invalid=()=>{throw Error('BACKUP_GRAPH_INVALID');};
/** Load adjacency only, never document bodies, image bytes or full historical bundles. */
// The reference workload has 100,000 tickets plus 20,000 classification nodes.
const maximumVertices=120000;
export function validateBackupGraph(db:DatabaseSync,budget:GraphBudget={vertices:maximumVertices,edges:500000}){
 if(!Number.isSafeInteger(budget.vertices)||budget.vertices<1||budget.vertices>maximumVertices||!Number.isSafeInteger(budget.edges)||budget.edges<1||budget.edges>500000)throw Error('BACKUP_GRAPH_LIMIT');
 const count=Number(db.prepare('SELECT (SELECT count(*) FROM nodes)+(SELECT count(*) FROM tickets) n').get()!.n);let edgeCount=Number(db.prepare('SELECT count(*) n FROM nodes WHERE parent_id IS NOT NULL').get()!.n);
 if(count>budget.vertices||edgeCount>budget.edges)throw Error('BACKUP_GRAPH_LIMIT');
 for(const table of ['nodes','tickets'])if(db.prepare('SELECT 1 FROM '+table+' WHERE length(id)>36 OR length(project_id)>36 LIMIT 1').get())invalid();
 const nodes=new Map<string,Vertex>(),tickets=new Map<string,Vertex>();
 for(const r of db.prepare('SELECT id,project_id,parent_id FROM nodes').iterate())nodes.set(String(r.id),{project:String(r.project_id),parent:r.parent_id===null?null:String(r.parent_id),edges:r.parent_id===null?[]:[String(r.parent_id)]});
 // Bound each projection inside SQLite before copying it into JS. OFFSET0
 // prevents flattening the aliases back into repeated CASE expressions; the
 // coroutine remains streaming (guarded by the work-count/early-stop test).
 // Count edges before retaining each row, stopping at the fixed budget rather
 // than scanning unrelated documents for a preliminary sum.
 for(const r of db.prepare("SELECT id,project_id,parent_ticket_id,CASE WHEN length(dependencies)>400000 THEN -1 ELSE dependencies END dependencies,CASE WHEN length(specs)>400000 THEN -1 ELSE specs END specs FROM (SELECT id,project_id,parent_ticket_id,json_extract(record,'$.definition.depends_on_ids') dependencies,json_extract(record,'$.definition.spec_ids') specs FROM tickets LIMIT -1 OFFSET 0)").iterate()){
  if(r.dependencies===-1||r.specs===-1)throw Error('BACKUP_GRAPH_LIMIT');
  let edges:any,specs:any;try{edges=JSON.parse(String(r.dependencies));specs=JSON.parse(String(r.specs));}catch{invalid();}if(!Array.isArray(edges)||!Array.isArray(specs)||edges.some(e=>typeof e!=='string')||new Set(edges).size!==edges.length)invalid();
  edgeCount+=edges.length+specs.length+1;if(edgeCount>budget.edges)throw Error('BACKUP_GRAPH_LIMIT');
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
 for(const [id,v]of tickets)for(const edge of v.edges){for(let current:string|null=edge;current;current=tickets.get(current)?.parent??null)if(current===id)invalid();for(let current=v.parent;current;current=tickets.get(current)?.parent??null)if(current===edge)invalid();}
 // Parent completion waits for descendants, so descendant-to-ancestor dependencies also form a cycle.
 for(const [id,v]of tickets)if(v.parent){const parent=tickets.get(v.parent);if(!parent||parent.project!==v.project)invalid();parent!.edges.push(id);}
 acyclic(tickets);
 const has=(name:string)=>!!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name);
 if(has('attachments')&&db.prepare("SELECT 1 FROM projects p LEFT JOIN attachments a ON a.id=json_extract(p.background,'$.asset_id') WHERE json_extract(p.background,'$.kind')='local_photo' AND (a.id IS NULL OR a.project_id<>p.id) LIMIT 1").get())invalid();
 if(has('completions')){
  if(db.prepare("SELECT 1 FROM completions c LEFT JOIN executions e ON e.id=c.execution_id WHERE e.id IS NULL OR e.ticket_id<>c.ticket_id OR json_extract(c.record,'$.id') IS NOT c.id OR json_extract(c.record,'$.ticket_id') IS NOT c.ticket_id OR json_extract(c.record,'$.execution_id') IS NOT c.execution_id LIMIT 1").get())invalid();
  if(db.prepare('SELECT 1 FROM tickets t LEFT JOIN completions c ON c.id=t.current_completion_id WHERE t.current_completion_id IS NOT NULL AND (c.id IS NULL OR c.ticket_id<>t.id) LIMIT 1').get())invalid();
 }
 if(has('parent_closures')&&db.prepare('SELECT 1 FROM tickets t LEFT JOIN parent_closures c ON c.id=t.current_closure_id WHERE t.current_closure_id IS NOT NULL AND (c.id IS NULL OR c.ticket_id<>t.id OR t.current_completion_id IS NOT NULL) LIMIT 1').get())invalid();
}
