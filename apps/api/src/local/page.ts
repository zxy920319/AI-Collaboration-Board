import {randomBytes} from 'node:crypto';
import type {FastifyRequest} from 'fastify';
import type {Store} from './store.ts';
import {CommandError,digest} from './commands.ts';

export const pageQuery={
  type:'object',additionalProperties:false,
  properties:{
    limit:{type:'string',pattern:'^(?:[1-9]|[1-9][0-9]|100)$'},
    cursor:{type:'string',maxLength:128},
  },
};

/** Opaque cursors are bound to an authorized collection and its exact version. */
export function stablePage<T extends {id:string;etag:string}>(store:Store,clock:()=>number,request:FastifyRequest,label:string,items:T[],knownSignature?:string){
  const {db,identity}=store,query=request.query as {limit?:string;cursor?:string},limit=Number(query.limit??50);
  const scope=digest(identity.workspace_id+':'+label),signature=knownSignature??digest(JSON.stringify(items.map(item=>[item.id,item.etag])));let offset=0;
  if(query.cursor){const row=db.prepare('SELECT * FROM hierarchy_cursors WHERE token=?').get(query.cursor);if(!row||row.scope!==scope||row.signature!==signature||Number(row.page_limit)!==limit||Number(row.expires_at)<=clock())throw new CommandError(409,'CURSOR_EXPIRED');offset=Number(row.page_offset);}
  let next:string|null=null;
  if(offset+limit<items.length){
    db.prepare('DELETE FROM hierarchy_cursors WHERE expires_at<=?').run(clock());
    const saved=db.prepare('SELECT token FROM hierarchy_cursors WHERE scope=? AND signature=? AND page_offset=? AND page_limit=?').get(scope,signature,offset+limit,limit);
    if(saved)next=String(saved.token);else{
      if(Number(db.prepare('SELECT count(*) AS n FROM hierarchy_cursors').get()!.n)>=1024)throw new CommandError(429,'RATE_LIMITED');
      next=randomBytes(32).toString('hex');db.prepare('INSERT INTO hierarchy_cursors VALUES (?,?,?,?,?,?)').run(next,scope,signature,offset+limit,limit,clock()+900000);
    }
  }
  return {data:items.slice(offset,offset+limit),meta:{request_id:request.id},page:{has_more:next!==null,next_cursor:next}};
}
