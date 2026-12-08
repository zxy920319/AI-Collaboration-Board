import type {Store} from './store.ts';
import type {Card} from './hierarchy.ts';
import {CommandError} from './commands.ts';
export function validBranch(value:string){return value.length>0&&value.length<=200&&!value.startsWith('-')&&!value.startsWith('/')&&!value.endsWith('/')&&!value.endsWith('.')&&!value.includes('..')&&!value.includes('@{')&&!/[\\\s~^:?*\[\]\x00-\x1f\x7f]/.test(value)&&value.split('/').every(part=>part&&!part.startsWith('.')&&!part.endsWith('.lock'))&&value!=='@'&&value!=='HEAD';}
/** A parent's own work branch is its children's target, never its own target. */
export function ticketRepository(store:Store,card:Card){
 const p=store.db.prepare('SELECT repository,repository_revision FROM projects WHERE id=?').get(card.project_id);
 if(!p?.repository)return null;
 const repository=JSON.parse(String(p.repository)),seen=new Set<string>();let id=card.parent_ticket_id;
 while(id){if(seen.has(id))throw new CommandError(409,'DEPENDENCY_CYCLE');seen.add(id);const row=store.db.prepare('SELECT record FROM tickets WHERE id=? AND project_id=?').get(id,card.project_id);if(!row)throw new CommandError(404,'NOT_FOUND');const parent=JSON.parse(String(row.record)) as Card;if(parent.work_branch){repository.integration_branch=parent.work_branch;break;}id=parent.parent_ticket_id;}
 return {...repository,configuration_revision:Number(p.repository_revision)};
}
