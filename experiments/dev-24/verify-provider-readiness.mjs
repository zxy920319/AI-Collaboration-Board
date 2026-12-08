import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createNativeCodexBroker,codexExecutable} from '../../apps/api/dist/local/codex/broker.js';
const root=await mkdtemp(join(tmpdir(),'acb-provider-readiness-'));
const report={date:'2026-12-07',real_provider:true,isolated_home:true,model_invoked:false,checks:[]};
let broker;
try{
 broker=createNativeCodexBroker({binary:codexExecutable(root),dataDirectory:root,onRequest:()=>{},onNotification:()=>{},onDisconnect:()=>{}});
 const connection=await broker.start();
 report.checks.push({scenario:'pinned native App Server initialize',status:'pass',connected:connection.connected});
 report.auth=await broker.authState();
 report.authenticated_turn=report.auth==='authenticated'?'pending':'blocked_login_required';
 report.home=root;
}catch(error){report.error=error.message;process.exitCode=1;}
finally{await broker?.close();await writeFile('experiments/dev-24/evidence/provider-readiness-2026-12-07.json',JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report));
