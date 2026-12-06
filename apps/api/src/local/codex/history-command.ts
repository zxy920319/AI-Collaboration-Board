import type {FastifyRequest} from 'fastify';
import type {Store} from '../store.ts';
import {canonicalJSON} from '../canonical.ts';
import {CommandError,digest} from '../commands.ts';
import {checkAuthority} from '../authority-check.ts';

type HistorySyncResult={complete:boolean;items_observed:number;omitted_items:number;observed_at:string};

/** Observations can be retried after interruption; successful HTTP results remain immutable. */
export function createHistorySyncCommands(store:Store){
 const {db,identity}=store;
 const pending=new Map<string,{input:string;result:Promise<HistorySyncResult>}>();
 return {async run(request:FastifyRequest,check:()=>void,read:()=>Promise<HistorySyncResult>):Promise<HistorySyncResult>{
  checkAuthority(request);
  const key=request.headers['idempotency-key'];
  if(!key)throw new CommandError(428,'PRECONDITION_REQUIRED');
  if(typeof key!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(key))throw new CommandError(400,'VALIDATION_FAILED');
  const scope=identity.workspace_id+':'+identity.owner_id+':'+request.method+':'+request.url.split('?')[0];
  const input=digest(canonicalJSON(request.body)),tag=JSON.stringify([scope,key]);
  const receipt=db.prepare('SELECT input_hash,response FROM idempotency WHERE scope=? AND key=?').get(scope,key);
  if(receipt&&receipt.input_hash!==input)throw new CommandError(409,'IDEMPOTENCY_KEY_REUSED');
  const running=pending.get(tag);
  if(running&&running.input!==input)throw new CommandError(409,'IDEMPOTENCY_KEY_REUSED');
  check();
  if(receipt)return JSON.parse(String(receipt.response));
  if(running){const result=await running.result;check();return result;}
  const result=(async()=>{
   // There is deliberately no database transaction around provider I/O.
   const observed=await read();check();
   db.exec('BEGIN IMMEDIATE');
   try{
    check();
    const previous=db.prepare('SELECT input_hash,response FROM idempotency WHERE scope=? AND key=?').get(scope,key);
    if(previous&&previous.input_hash!==input)throw new CommandError(409,'IDEMPOTENCY_KEY_REUSED');
    if(!previous)db.prepare('INSERT INTO idempotency VALUES (?,?,?,?)').run(scope,key,input,JSON.stringify(observed));
    db.exec('COMMIT');
    return previous?JSON.parse(String(previous.response)):observed;
   }catch(error){db.exec('ROLLBACK');throw error;}
  })();
  const entry={input,result};pending.set(tag,entry);
  try{return await result;}finally{if(pending.get(tag)===entry)pending.delete(tag);}
 }};
}
