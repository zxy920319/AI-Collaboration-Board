import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import type {registerContext} from './context.ts';
import type {Card} from './hierarchy.ts';
import type {NativeBridge} from './native-browser.ts';
import {agentActor} from './agents.ts';
import {checkAuthority} from './authority-check.ts';
import {CommandError,reject} from './commands.ts';
import {assessmentFor} from './ticket-assessment.ts';
const params={type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',format:'uuid'}}};
const redact=(value:unknown)=>String(value??'').replace(/ac[bs]_[a-f0-9]{64}|sk-[a-zA-Z0-9_-]{12,}|Bearer\s+\S+/gi,'[redacted]').replace(/((?:password|token|secret|api[_-]?key)\s*[:=]\s*)[^\r\n]+/gi,'$1[redacted]');
export function registerSessionHistory(app:FastifyInstance,store:Store,clock:()=>number,context:ReturnType<typeof registerContext>,bridge:NativeBridge|undefined,ownerToken:(request:any)=>string){
 const {db}=store;
 function linkedSession(id:string){const row=db.prepare('SELECT record FROM collaboration_sessions WHERE id=? AND EXISTS(SELECT 1 FROM ticket_sessions WHERE session_id=?)').get(id,id);if(!row)throw new CommandError(404,'NOT_FOUND');return JSON.parse(String(row.record));}
 app.post<{Params:{id:string};Body:Record<string,never>}>('/sessions/:id/open-original',{schema:{params,body:{type:'object',additionalProperties:false}}},async(request,reply)=>{
  try{if(agentActor(request))return reject(reply,403,'FORBIDDEN');const s=linkedSession(request.params.id);if(!bridge)return reject(reply,503,'NATIVE_BRIDGE_UNAVAILABLE');
   if(s.provider!=='external'||!s.automatic_binding_key||!s.thread_id||!s.native_cwd)return reject(reply,409,'SESSION_METADATA_UNAVAILABLE');
   const data=await bridge({name:'__witchupOpenSession',args:[{sessionId:s.thread_id,cwd:s.native_cwd}],pageId:request.id,pageUrl:'http://'+request.headers.host+'/',cookie:request.headers.cookie??'',ownerSessionToken:ownerToken(request)});checkAuthority(request);return {data,meta:{request_id:request.id}};
  }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);return reject(reply,409,error instanceof Error&&/^[A-Z_]{1,80}$/.test(error.message)?error.message:'SESSION_NATIVE_UNAVAILABLE');}
 });
 app.post<{Params:{id:string};Body:{session_id:string}}>('/tickets/:id/session-handoff',{schema:{params,body:{type:'object',additionalProperties:false,required:['session_id'],properties:{session_id:{type:'string',format:'uuid'}}}}},async(request,reply)=>{
  try{if(agentActor(request))return reject(reply,403,'FORBIDDEN');const row=db.prepare('SELECT record FROM tickets WHERE id=?').get(request.params.id);if(!row)throw new CommandError(404,'NOT_FOUND');const ticket=JSON.parse(String(row.record)) as Card;
   if(!db.prepare('SELECT 1 FROM ticket_sessions WHERE ticket_id=? AND session_id=?').get(ticket.id,request.body.session_id))throw new CommandError(404,'NOT_FOUND');
   const current=context.current(ticket),assessment=assessmentFor(store,ticket.id),generated_at=new Date(clock()).toISOString();
   const reports=db.prepare("SELECT id,record FROM execution_progress WHERE execution_id IN (SELECT id FROM executions WHERE ticket_id=? AND session_id=?) ORDER BY rowid DESC LIMIT 10").all(ticket.id,request.body.session_id);
   const sources=[`/api/v1/tickets/${ticket.id}/context`,`/api/v1/tickets/${ticket.id}/assessment`,`/api/v1/tickets/${ticket.id}/executions`,`/api/v1/tickets/${ticket.id}/completions`,...reports.map(r=>`/api/v1/executions/${JSON.parse(String(r.record)).execution_id}/progress#${r.id}`)];
   const latest=reports.map(r=>JSON.parse(String(r.record))).map(r=>`- ${r.created_at}: ${redact(r.summary).slice(0,1000)}${r.next_step?'；下一步：'+redact(r.next_step).slice(0,1000):''}${r.evidence?.length?'；成果引用：'+r.evidence.slice(0,10).map((a:{uri:string})=>redact(a.uri)).join(', '):''}`).join('\n')||'- 尚无已同步的该会话进度报告。';
   const native=linkedSession(request.body.session_id),executions=db.prepare('SELECT record FROM executions WHERE ticket_id=? AND session_id=? ORDER BY rowid DESC LIMIT 10').all(ticket.id,request.body.session_id).map(r=>JSON.parse(String(r.record)));
   const known=executions.map(e=>`- execution ${e.id}：${e.state}${e.blockage?`；阻塞：${redact(e.blockage.reason)}；解除条件：${redact(e.blockage.unblock_condition)}；下一步：${redact(e.blockage.next_step)}；${e.blockage.resolved_at?'已解除 '+e.blockage.resolved_at:'未解除'}`:''}`).join('\n')||'- 尚无该会话的执行记录。';
   const results=db.prepare('SELECT c.id,c.record FROM completions c JOIN executions e ON e.id=c.execution_id WHERE e.ticket_id=? AND e.session_id=? ORDER BY c.rowid DESC LIMIT 5').all(ticket.id,request.body.session_id).map(r=>{const c=JSON.parse(String(r.record));return `- completion ${r.id}：${redact(c.summary).slice(0,1000)}；${redact(c.result?.body).slice(0,1000)}；${(c.result?.artifact_refs??[]).slice(0,10).map((a:{uri:string})=>redact(a.uri)).join(', ')}`;}).join('\n')||'- 尚无该会话已接收的完成成果。';
   const body=`# Witchup 主动交接摘要\n生成时间：${generated_at}\n\n任务：${redact(ticket.key??ticket.id)} ${redact(ticket.title)}\n项目：${ticket.project_id}\n会话：${request.body.session_id}\n原生 Codex session：${redact(native.thread_id??'未记录')}；原目录：${redact(native.native_cwd??'未记录')}\n当前状态：${ticket.state}；要求版本：${ticket.task_version}\n快照摘要 snapshot SHA256：${current.hash}\n\n目标：${redact(ticket.definition.description).slice(0,3000)}\n\n当前验收：${assessment.passed}/${assessment.required} 通过；${assessment.waived} 项豁免。未满足门槛：${assessment.remaining_gates.join(', ')||'无'}。\n\n已同步的该会话进展：\n${latest}\n\n已记录执行与阻塞：\n${known}\n\n该会话已接收成果：\n${results}\n\n原始对话未导入；摘要不含原始聊天全文，也无法推断尚未补交的离线工作。\n继续前重新读取 context、项目 Instructions、关联 Spec、祖先约束及依赖成果，核对要求版本、归属和 execution；本摘要不会认领、启动或完成任务。\n\n来源：\n${sources.map(s=>'- '+s).join('\n')}\n\n建议技能 skills：handoff；需要继续实现时使用 executing-plans；排障时使用 systematic-debugging。按当前环境实际可用技能选择。`;
   return {data:{generated_at,body: redact(body),source_gaps:['ORIGINAL_TRANSCRIPT_NOT_IMPORTED','UNREPORTED_OFFLINE_WORK_UNKNOWN'],sources},meta:{request_id:request.id}};
  }catch(error){if(error instanceof CommandError)return reject(reply,error.status,error.message);throw error;}
 });
}
