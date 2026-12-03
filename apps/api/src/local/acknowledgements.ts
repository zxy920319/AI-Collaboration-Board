import {randomUUID} from 'node:crypto';
import type {FastifyRequest} from 'fastify';
import type {Store} from './store.ts';
import {agentActor} from './agents.ts';
import {auditIdentity} from './commands.ts';
/** Caller owns the surrounding business transaction; each declaration is immutable. */
export function appendAcknowledgement(store:Store,request:FastifyRequest,executionId:string,snapshotId:string,workspaceReport:object,clock:()=>number){
 const id=randomUUID(),actor=agentActor(request),data={id,etag:`"ack-report-${id}"`,execution_id:executionId,snapshot_id:snapshotId,workspace_report:workspaceReport,acknowledged_at:new Date(clock()).toISOString(),actor_id:auditIdentity(store).actor_id,source:actor?'session_reported':'owner_confirmed',session_id:actor?.sessionId??null};
 store.db.prepare('INSERT INTO execution_ack_reports(id,execution_id,snapshot_id,record) VALUES (?,?,?,?)').run(id,executionId,snapshotId,JSON.stringify(data));return data;
}
