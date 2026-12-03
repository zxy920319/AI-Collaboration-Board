import '../prepare-scratch.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {startRuntime,openWorkbench} from '../../apps/desktop/runtime.mjs';
import {openStore} from '../../apps/api/dist/local/store.js';
import {grantDirectory} from '../../apps/api/dist/local/files.js';
// Interactive owner test harness, never auto-authenticates or sends model input.
const root=resolve('tmp/dev24-workbench'),dataDirectory=join(root,'application-data'),workspace=join(root,'workspace'),profileDirectory=join(root,'browser');await mkdir(workspace,{recursive:true});let runtime,workbench,timer;
async function read(path){const r=await workbench.context.request.get(runtime.origin+'/api/v1'+path);if(r.status()!==200)throw Error('WORKBENCH_READ_FAILED');return (await r.json()).data;}
async function write(method,path,data,etag){const csrf=(await read('/auth/csrf')).csrf_token,r=await workbench.context.request.fetch(runtime.origin+'/api/v1'+path,{method,headers:{Origin:runtime.origin,'X-CSRF-Token':csrf,'Idempotency-Key':crypto.randomUUID(),...(etag?{'If-Match':etag}:{})},data});if(!r.ok())throw Error('WORKBENCH_COMMAND_'+r.status());return (await r.json()).data;}
try{
 runtime=await startRuntime({dataDirectory});workbench=await openWorkbench(runtime,{dataDirectory,profileDirectory,headless:false});
 const projects=await read('/projects');let p=projects.find(p=>p.key==='DEV24CHECK');p??=await write('POST','/projects',{name:'Codex 独立原生验证',key:'DEV24CHECK',default_ticket_type:'general'});
 let instruction=await read('/projects/'+p.id+'/instruction');if(!instruction.published){instruction=await write('PATCH','/projects/'+p.id+'/instruction',{body:'此项目仅用于本应用独立Codex验证。只在专用测试工作目录内操作。所有对话与审批仅属于测试；不要访问真实项目、不要网络请求、不要提交或推送。真实轮次结束不改变业务任务进度。'},instruction.etag);await write('POST','/projects/'+p.id+'/instruction/publish',{change_note:'建立隔离验证边界'},instruction.etag);}
 const agents=await read('/agents');let agent=agents.find(a=>a.name==='Codex 原生验证'&&!a.disabled);agent??=await write('POST','/agents',{name:'Codex 原生验证'});
 const sessions=await read('/projects/'+p.id+'/sessions');let session=sessions.find(s=>s.agent_id===agent.id&&s.provider==='codex'&&s.active);session??=await write('POST','/projects/'+p.id+'/sessions',{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null});
 if(!session.thread_id){const store=openStore(join(dataDirectory,'board.sqlite'));let grant;try{grant=grantDirectory(store,workspace,'read_write');}finally{store.close();}session=await write('PATCH','/sessions/'+session.id+'/binding',{thread_id:null,directory_grant_id:grant,mode:'managed',single_writer_confirmed:true},session.etag);}
 const tickets=await read('/projects/'+p.id+'/ticket-index');let ticket=tickets.find(t=>t.title==='原生对话与可靠交回验证');if(ticket)ticket=await read('/tickets/'+ticket.id);else ticket=await write('POST','/projects/'+p.id+'/tickets',{title:'原生对话与可靠交回验证',type:'general',definition:{description:'在专用测试目录验证独立登录、对话、审批、提问、重启与送达记录。',scope:['仅专用测试目录','明确发送与原请求响应'],out_of_scope:['真实项目文件','真实部署与提交'],acceptance:[{id:'AC-1',text:'原生事件与审批响应对应正确thread/turn/request，业务归属和进度不自动变化。',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'});
 if(ticket.state==='backlog')ticket=await write('POST','/tickets/'+ticket.id+'/transition',{action:'prepare'},ticket.etag);
 if(!ticket.session_id){const snapshot=await read('/tickets/'+ticket.id+'/context');ticket=await write('POST','/tickets/'+ticket.id+'/claim',{session_id:session.id,expected_assignment_epoch:ticket.assignment_epoch,snapshot_id:snapshot.snapshot_id},ticket.etag);}
 await workbench.page.goto(runtime.origin+'/projects/'+p.id+'/tickets/'+ticket.id+'?conversation='+session.id+'&pane=chat');await workbench.page.locator('.conversation-panel').waitFor();await workbench.page.locator('.chat-setup').evaluate(e=>e.open=true);
 const manifest={date:'2026-12-03',origin:runtime.origin,project_id:p.id,ticket_id:ticket.id,session_id:session.id,thread_id:session.thread_id,workspace_label:'Dedicated local test workspace',model_invoked:false};await writeFile(join(root,'workbench.json'),JSON.stringify(manifest,null,2));console.log(JSON.stringify({event:'WORKBENCH_READY',...manifest}));let last;
 timer=setInterval(async()=>{try{const auth=await read('/local/codex/auth');if(auth.provider_auth!==last){last=auth.provider_auth;console.log(JSON.stringify({event:'PROVIDER_AUTH_STATE',state:last}));}}catch{}},5000);
 await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve);workbench.context.once('close',resolve);});
}finally{clearInterval(timer);await workbench?.context.close().catch(()=>{});await runtime?.stop();}
