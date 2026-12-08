import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
const [packageRoot,dataDirectory,action,expected]=process.argv.slice(2);
assert.equal(resolve(process.execPath).toLowerCase(),resolve(packageRoot,'runtime/node.exe').toLowerCase());
const {startRuntime,openWorkbench}=await import(pathToFileURL(join(packageRoot,'apps/desktop/runtime.mjs')));
const {codexExecutable,createNativeCodexBroker}=await import(pathToFileURL(join(packageRoot,'apps/api/dist/local/codex/broker.js')));
const {secureDataDirectory}=await import(pathToFileURL(join(packageRoot,'apps/api/dist/local/secrets.js')));
secureDataDirectory(dataDirectory);
const cliVersion=execFileSync(codexExecutable(dataDirectory),['--version'],{encoding:'utf8',windowsHide:true,timeout:15000,env:{...process.env,CODEX_HOME:join(dataDirectory,'codex-home')}}).trim();
assert.equal(cliVersion,'codex-cli 0.172.0');
let nativeReadiness=null;
async function reportProgress(phase){if(process.env.ACB_TEST_PROGRESS_PATH)await writeFile(process.env.ACB_TEST_PROGRESS_PATH,JSON.stringify({phase,time:new Date().toISOString(),native_readiness:nativeReadiness}));}
await reportProgress('cli_checked');
if(process.env.ACB_TEST_NATIVE_READY==='1'&&action==='hold'){
 const broker=createNativeCodexBroker({binary:codexExecutable(dataDirectory),dataDirectory,onRequest:()=>{},onNotification:()=>{},onDisconnect:()=>{}});
 nativeReadiness={initialized:false,scope_verified:false,model_invoked:false};
 try{
  await reportProgress('native_initializing');const connection=await broker.start();nativeReadiness.initialized=connection.connected;nativeReadiness.auth=await broker.authState();
  await reportProgress('native_scope_probe');const workspace=await mkdtemp(join(tmpdir(),'acb-clean-native-scope-'));
  try{await broker.workspacePolicy(workspace,'read_write');nativeReadiness.scope_verified=broker.hasScope(workspace,'read_write');}catch(error){nativeReadiness.scope_error=error.message;}
 }catch(error){nativeReadiness.error=error.message;}finally{await reportProgress('native_closing');await broker.close();await reportProgress('native_closed');}
}
const headless=process.env.ACB_TEST_HEADED!=='1';
let runtime,workbench;
try{
 await reportProgress('runtime_starting');runtime=await startRuntime({dataDirectory});await reportProgress('runtime_ready');workbench=await openWorkbench(runtime,{dataDirectory,headless});const page=workbench.page;await page.waitForSelector('#main');await reportProgress('workbench_ready');
 const result=await page.evaluate(async({action,expected})=>{
  const metadata=(await (await fetch('/api/v1/local/app')).json()).data;
  if(action==='hold'){
   const projects=(await (await fetch('/api/v1/projects?limit=100')).json()).data;
   const retained=projects.find(value=>value.key==='LIFECYCLE');
   if(retained){
    if(projects.length!==1||retained.name!=='Installed lifecycle data')throw Error('Unexpected existing acceptance data');
    const tasks=(await (await fetch('/api/v1/projects/'+retained.id+'/tickets')).json()).data;
    const task=tasks.find(value=>value.title==='Installed first task');if(!task)throw Error('Original acceptance task is missing');
    return {project_id:retained.id,ticket_id:task.id,created_new:false,metadata};
   }
   const csrf=(await (await fetch('/api/v1/auth/csrf')).json()).data.csrf_token;
   const response=await fetch('/api/v1/projects',{method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf,'idempotency-key':crypto.randomUUID()},body:JSON.stringify({name:'Installed lifecycle data',key:'LIFECYCLE',default_ticket_type:'general'})});
   if(!response.ok)throw Error(await response.text());
   const project=(await response.json()).data;
   const task=await fetch('/api/v1/projects/'+project.id+'/tickets',{method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf,'idempotency-key':crypto.randomUUID()},body:JSON.stringify({title:'Installed first task',type:'general',definition:{description:'Created from the installed workbench',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Task persists after reopening',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})});
   if(!task.ok)throw Error(await task.text());return {project_id:project.id,ticket_id:(await task.json()).data.id,created_new:true,metadata};
  }
  const response=await (await fetch('/api/v1/projects/'+expected)).json();if(!response.data)throw Error(JSON.stringify(response));const tasks=(await (await fetch('/api/v1/projects/'+expected+'/tickets')).json()).data;
  const task=tasks.find(value=>value.title==='Installed first task');if(!task)throw Error('Original installed task is missing');
  return {project_id:response.data.id,ticket_id:task.id,metadata};
 },{action,expected});
 await page.goto(runtime.origin+'/projects/'+result.project_id+'/tickets/'+result.ticket_id);
 await page.waitForFunction(()=>document.querySelector('#main')?.textContent.includes('Installed first task'));
 await reportProgress('task_visible');
 if(process.env.ACB_TEST_SCREENSHOT)await page.screenshot({path:process.env.ACB_TEST_SCREENSHOT,fullPage:true});
 console.log(JSON.stringify({ready:true,headless,native_readiness:nativeReadiness,native_cli_version:cliVersion,...result}));
 if(action==='hold')await new Promise(resolve=>{process.stdin.once('data',resolve);process.stdin.resume();});
}finally{await workbench?.context.close();await runtime?.stop();}
