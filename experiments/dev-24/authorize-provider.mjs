import {readFile,writeFile} from 'node:fs/promises';
import {createNativeCodexBroker,codexExecutable} from '../../apps/api/dist/local/codex/broker.js';
const readiness=JSON.parse(await readFile('experiments/dev-24/evidence/provider-readiness-2026-12-07.json','utf8'));
let completed=false;
const broker=createNativeCodexBroker({binary:codexExecutable(readiness.home),dataDirectory:readiness.home,onRequest:()=>{},onNotification:n=>{if(n.method==='account/login/completed')completed=true;},onDisconnect:()=>{}});
try{
 const transport=await broker.start();
 if(await broker.authState()!=='authenticated'){
  const login=await transport.call('account/login/start',{type:'chatgptDeviceCode'});
  console.log(JSON.stringify({verification_url:login.verificationUrl,user_code:login.userCode}));
  const expires=Date.now()+15*60*1000;
  while(Date.now()<expires){
   await new Promise(resolve=>setTimeout(resolve,3000));
   if(await broker.authState()==='authenticated'){completed=true;break;}
  }
 }
 const authenticated=await broker.authState()==='authenticated';
 await writeFile('experiments/dev-24/evidence/provider-authorization-2026-12-07.json',JSON.stringify({date:'2026-12-07',home:readiness.home,authenticated},null,2)+'\n');
 console.log(JSON.stringify({authenticated}));if(!authenticated)process.exitCode=1;
}finally{await broker.close();}
