import '../prepare-scratch.mjs';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createNativeCodexBroker,codexExecutable} from '../../apps/api/dist/local/codex/broker.js';

// Invoke only after explicit owner approval: the official helper can change Windows
// sandbox accounts, ACLs and firewall settings and may request elevation through UAC.
if(process.argv.length!==3||process.argv[2]!=='--configure-windows-isolation')throw Error('EXPLICIT_OWNER_APPROVAL_REQUIRED');
const root=resolve('tmp/dev24-workbench'),dataDirectory=join(root,'application-data'),workspace=join(root,'workspace');
await mkdir(workspace,{recursive:true});
let completed;const completion=new Promise(resolve=>{completed=resolve;});
const broker=createNativeCodexBroker({binary:codexExecutable(dataDirectory),dataDirectory,onRequest:()=>{throw Error('UNEXPECTED_PROVIDER_REQUEST');},onNotification:n=>{if(n.method==='windowsSandbox/setupCompleted')completed(n.params);},onDisconnect:()=>completed({success:false,error:'PROVIDER_DISCONNECTED'})});
let timer;
try{
 const transport=await broker.start(),readiness=await transport.call('windowsSandbox/readiness');
 console.log(JSON.stringify({version:'0.172.0',readiness:readiness.status,model_invoked:false}));
 if(readiness.status!=='ready'){
  const receipt=await transport.call('windowsSandbox/setupStart',{mode:'elevated',cwd:workspace});
  if(receipt.started!==true)throw Error('WINDOWS_SANDBOX_SETUP_NOT_STARTED');
  console.log('Official Windows sandbox setup started; complete any Windows consent prompt.');
  const result=await Promise.race([completion,new Promise(resolve=>{timer=setTimeout(()=>resolve({success:false,error:'SETUP_TIMEOUT'}),600000);})]);
  if(result.success!==true){console.error('Official setup diagnostic: '+String(result.error??'no diagnostic').replaceAll(root,'<WORKBENCH>').replaceAll(process.env.USERPROFILE??'NOT_PROFILE','<USER>').slice(0,2000));throw Error('WINDOWS_SANDBOX_SETUP_UNCONFIRMED');}
 }
 await broker.workspacePolicy(workspace,'read_write');
 console.log(JSON.stringify({isolation_preflight:'verified',model_invoked:false,credentials_read:false,workbench_root:root}));
}finally{clearTimeout(timer);await broker.close();}
