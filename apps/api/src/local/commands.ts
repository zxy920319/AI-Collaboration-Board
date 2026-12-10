import {withMutationContext} from './mutation-audit.ts';
import {checkAuthority} from './authority-check.ts';
import {AsyncLocalStorage} from 'node:async_hooks';
import {agentActor} from './agents.ts';
import {createHash} from 'node:crypto';
import type {FastifyRequest,FastifyReply} from 'fastify';
import type {Store} from './store.ts';

const reportedTime=new AsyncLocalStorage<string|undefined>();
const source=new AsyncLocalStorage<ReturnType<typeof agentActor>>();
export function auditIdentity(store:Store){const actor=source.getStore();return {actor_id:actor?.id??store.identity.owner_id,source:actor?'session':'owner',session_id:actor?.sessionId??null,planning_reason:actor?.planningReason??null,source_etag:actor?.sourceEtag??null,...(reportedTime.getStore()?{client_reported_at:reportedTime.getStore()}:{})};}
export type ErrorDetails={field?:string;object_id?:string;related_ids?:string[];reason?:string;size_bytes?:number;limit_bytes?:number};
export class CommandError extends Error {status:number;details?:ErrorDetails;constructor(status:number,code:string,details?:ErrorDetails){super(code);this.status=status;if(details)this.details=details;}}
export const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const canonical=(value:unknown):unknown=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)])):value;
export const sameJSON=(a:unknown,b:unknown)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export function reject(reply:FastifyReply,status:number,code:string,details?:ErrorDetails){return reply.code(status).send({error:{code,message:code,retryable:status===503,...(details?{details}:{})},meta:{request_id:reply.request.id}});}
export function match(request:FastifyRequest,etag:string){if(!request.headers['if-match'])throw new CommandError(428,'PRECONDITION_REQUIRED');if(request.headers['if-match']!==etag)throw new CommandError(412,'VERSION_MISMATCH');}
export function command<T extends {etag:string}>(store:Store,request:FastifyRequest,reply:FastifyReply,status:number,run:()=>T,redact?:(data:T)=>T) {
  const key=request.headers['idempotency-key'];
  if(!key)return reject(reply,428,'PRECONDITION_REQUIRED');
  if(typeof key!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key))return reject(reply,400,'VALIDATION_FAILED');
  const reported=request.headers['x-client-reported-at'];if(reported!==undefined&&(typeof reported!=='string'||reported.length>64||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(reported)||!Number.isFinite(Date.parse(reported))))return reject(reply,400,'VALIDATION_FAILED');
  const actor=agentActor(request);const principal=actor?actor.id+':'+actor.sessionId:store.identity.owner_id;
  const scope=`${store.identity.workspace_id}:${principal}:${request.method}:${request.url.split('?')[0]}`;
  const input=digest(JSON.stringify(canonical(request.body)));
  const db=store.db;db.exec('BEGIN IMMEDIATE');
  try {
    checkAuthority(request);
    const previous=db.prepare('SELECT * FROM idempotency WHERE scope=? AND key=?').get(scope,key);
    if(previous){if(previous.input_hash!==input)throw new CommandError(409,'IDEMPOTENCY_KEY_REUSED');const data=JSON.parse(String(previous.response));db.exec('COMMIT');return reply.code(status).header('ETag',data.etag).send({data,meta:{request_id:request.id,replayed:true}});}
    const body=request.body as {reason?:string;change_note?:string}|undefined;const data=reportedTime.run(reported,()=>source.run(actor,()=>withMutationContext({request_id:request.id,actor_id:actor?.id??store.identity.owner_id,session_id:actor?.sessionId??null,source:actor?'session':'owner',reason:actor?.planningReason??body?.reason??body?.change_note??null,operation:request.method+' '+request.routeOptions.url},run)));db.prepare('INSERT INTO idempotency VALUES (?,?,?,?)').run(scope,key,input,JSON.stringify(redact?redact(data):data));db.exec('COMMIT');
    return reply.code(status).header('ETag',data.etag).send({data,meta:{request_id:request.id}});
  }catch(error){db.exec('ROLLBACK');if(error instanceof CommandError)return reject(reply,error.status,error.message,error.details);throw error;}
}
