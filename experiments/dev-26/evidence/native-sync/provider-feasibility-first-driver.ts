import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {readFile,mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createNativeCodexBroker,codexExecutable} from '../../apps/api/src/local/codex/broker.ts';
import type {CodexTransport} from '../../apps/api/src/local/codex/transport.ts';
const authorization=JSON.parse(await readFile('experiments/dev-24/evidence/provider-authorization-2026-12-07.json','utf8'));
assert.equal(authorization.authenticated,true);
const workspace=await mkdtemp(resolve('tmp/native-tools-workspace-')),cache=await mkdtemp(join(authorization.home,'tool-probe-'));
const evidence=resolve('experiments/dev-26/evidence/native-sync');await mkdir(evidence,{recursive:true});
const nonce='SKILL_'+randomUUID().replaceAll('-',''),skill=join(cache,'SKILL.md');
await writeFile(skill,'---\nname: acb-static-probe\ndescription: Return a fixed acceptance token without tools.\n---\nWhen explicitly selected, answer exactly '+nonce+'. Do not run any tools.\n');
let connection:CodexTransport|undefined,answer='',complete=false;const requests:string[]=[],notifications:string[]=[];
const broker=createNativeCodexBroker({binary:codexExecutable(authorization.home),dataDirectory:authorization.home,onRequest:request=>{requests.push(request.method);if(request.method==='item/commandExecution/requestApproval'||request.method==='item/fileChange/requestApproval')connection?.reply(request,{decision:'decline'});},onNotification:n=>{notifications.push(n.method);if(n.method==='item/agentMessage/delta')answer+=String(n.params.delta??'');if(n.method==='turn/completed')complete=true;},onDisconnect:()=>{}});
const report:any={date:'2026-12-07',provider:'codex-cli 0.172.0',static_skill_outside_workspace:true,global_config_written:false};
try{
 connection=await broker.start();const policy=await broker.workspacePolicy(workspace,'read_write');
 const started=await connection.call('thread/start',{cwd:workspace,approvalPolicy:'untrusted',approvalsReviewer:'user',permissions:policy.profileId,config:policy.config,runtimeWorkspaceRoots:[workspace]});
 assert.equal(typeof started.thread?.id,'string');report.thread_id=started.thread.id;
 const turn=await connection.call('turn/start',{threadId:started.thread.id,input:[{type:'skill',name:'acb-static-probe',path:skill},{type:'text',text:'Use only the explicitly selected Skill instructions. Reply with its fixed acceptance token and nothing else; do not call tools.',text_elements:[]}]});report.turn_id=turn.turn?.id;
 const deadline=Date.now()+45000;while(!complete&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,200));
 report.turn_completed=complete;report.exact_private_skill_token_received=answer.trim()===nonce;report.provider_requests=requests;report.notification_methods=[...new Set(notifications)];
 const mcp=await connection.call('thread/start',{cwd:workspace,approvalPolicy:'untrusted',approvalsReviewer:'user',permissions:policy.profileId,config:{...policy.config,'mcp_servers.acb_tool_probe':{url:'https://developers.openai.com/mcp',startup_timeout_sec:15}},runtimeWorkspaceRoots:[workspace]});
 report.mcp_thread_id=mcp.thread?.id;
 const status=await connection.call('mcpServerStatus/list',{threadId:mcp.thread.id,serverName:'acb_tool_probe',limit:20});
 report.mcp_status=(status.data??[]).map((s:any)=>({name:s.name,authStatus:s.authStatus,runtimeStatus:s.runtimeStatus,tools_count:Object.keys(s.tools??{}).length,httpOrigin:s.httpOrigin,tools_error:s.toolsError!==null}));
 assert.equal(report.exact_private_skill_token_received,true,'native explicit Skill input must deliver the private pinned artifact without broadening workspace permission');
 report.result='pass';
}catch(error){report.result='fail';report.error=error instanceof Error?error.message:'UNKNOWN';throw error;}
finally{await broker.close();await writeFile(join(evidence,'provider-feasibility.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));assert.ok(resolve(workspace).startsWith(resolve('tmp/native-tools-workspace-')));await rm(workspace,{recursive:true,force:true});assert.ok(cache.startsWith(join(authorization.home,'tool-probe-')));await rm(cache,{recursive:true,force:true});}
