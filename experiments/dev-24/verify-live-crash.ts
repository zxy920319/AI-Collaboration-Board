import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {localFixture} from '../../apps/api/test/local-fixture.ts';
import {openStore} from '../../apps/api/src/local/store.ts';
import {createNativeCodexBroker,codexExecutable} from '../../apps/api/src/local/codex/broker.ts';
const previous=JSON.parse(await readFile('experiments/dev-24/evidence/live-product-2026-12-07.json','utf8'));
const cleanup:Array<()=>any>=[];let replyWrites=0,threadCreates=0;
const wrapped=new WeakSet();const report:any={date:'2026-12-07',real_provider:true,fault:'terminate only this verifier owned App Server while approval is pending',checks:[]};
try{
 const binary=codexExecutable(previous.data_directory);
 const f=await localFixture({after:(fn:any)=>cleanup.push(fn)} as any,Date.now,undefined,{store:openStore(join(previous.data_directory,'live-api.sqlite')),native:{binary,dataDirectory:previous.data_directory,pickDirectory:async()=>previous.workspace,createBroker:options=>{
  const broker=createNativeCodexBroker(options),start=broker.start;
  broker.start=async()=>{const t=await start();if(!wrapped.has(t)){wrapped.add(t);const call=t.call,reply=t.reply;t.call=async(method,params)=>{if(method==='thread/start')threadCreates++;return call(method,params);};t.reply=(wire,result)=>{replyWrites++;reply(wire,result);};}return t;};return broker;
 }}});
 const read=async(path:string)=>{const response=await f.read(path);assert.equal(response.statusCode,200,response.body);return response.json().data;};
 const resume=async()=>{const s=await read('/sessions/'+previous.session_id),c=await read('/tickets/'+previous.ticket_id);const response=await f.write('POST','/sessions/'+s.id+'/resume',{ticket_id:c.id,expected_thread_id:s.thread_id,expected_assignment_epoch:c.assignment_epoch},s.etag);assert.equal(response.statusCode,200,response.body);return response.json().data;};
 let session=await resume();const card=await read('/tickets/'+previous.ticket_id);let context=await read('/tickets/'+card.id+'/context');
 const base={ticket_id:card.id,decision_id:null,expected_thread_id:session.thread_id,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id,mode:'start',expected_turn_id:null};
 const sent=await f.write('POST','/sessions/'+session.id+'/send',{...base,text:"Run the shell command Write-Output 'LIVE-CRASH-ACK' using the native command tool and request one-time approval before execution."},session.etag);assert.equal(sent.statusCode,201,sent.body);
 let pending:any;const until=Date.now()+120000;
 while(Date.now()<until){const requests=await read('/sessions/'+session.id+'/requests?limit=100');pending=requests.find((r:any)=>r.kind==='command_approval');if(pending)break;await new Promise(resolve=>setTimeout(resolve,1000));}
 assert.ok(pending,'Native approval was not observed');
 const powershell=join(process.env.SystemRoot!,'System32/WindowsPowerShell/v1.0/powershell.exe');
 const query="Get-CimInstance Win32_Process -Filter 'ParentProcessId="+process.pid+"' | Where-Object { $_.Name -eq 'codex.exe' } | Select-Object ProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress";
 const raw=JSON.parse(execFileSync(powershell,['-NoProfile','-Command',query],{encoding:'utf8',windowsHide:true}));
 const children=(Array.isArray(raw)?raw:[raw]).filter(p=>p.ExecutablePath?.toLowerCase()===binary.toLowerCase()&&p.CommandLine.includes('app-server'));
 assert.equal(children.length,1,'Owned native process identity was not unique');
 execFileSync('taskkill.exe',['/PID',String(children[0].ProcessId),'/T','/F'],{windowsHide:true,stdio:'pipe'});
 const deadline=Date.now()+15000;while(Date.now()<deadline){session=await read('/sessions/'+session.id);if(session.runtime==='unknown')break;await new Promise(resolve=>setTimeout(resolve,250));}
 assert.equal(session.runtime,'unknown');assert.equal((await read('/sessions/'+session.id+'/requests?limit=100')).length,0);
 const stale=await f.write('POST','/sessions/'+session.id+'/requests/'+pending.id+'/reply',{provider_request_id:pending.provider_request_id,expected_thread_id:pending.thread_id,expected_turn_id:pending.turn_id,decision:'approve_once',answers:[]},pending.etag);
 assert.equal(stale.statusCode,409,stale.body);assert.equal(replyWrites,0);report.checks.push('actual native crash expires the old approval and a stale approve request makes zero native reply writes');
 session=await resume();assert.equal(session.thread_id,previous.checks[1].thread_id);assert.equal(threadCreates,0);
 context=await read('/tickets/'+card.id+'/context');session=await read('/sessions/'+session.id);
 const continued=await f.write('POST','/sessions/'+session.id+'/send',{...base,snapshot_id:context.snapshot_id,text:'Reply with exactly LIVE-RESUME-AFTER-CRASH on one short line.'},session.etag);assert.equal(continued.statusCode,201,continued.body);
 let observed=false;const complete=Date.now()+120000;
 while(Date.now()<complete){const history=await read('/sessions/'+session.id+'/history?limit=100');session=await read('/sessions/'+session.id);if(history.some((m:any)=>m.role==='assistant'&&m.text.includes('LIVE-RESUME-AFTER-CRASH'))&&['idle','turn_ended'].includes(session.runtime)){observed=true;break;}await new Promise(resolve=>setTimeout(resolve,1000));}
 assert.equal(observed,true);assert.equal((await read('/tickets/'+card.id)).state,'todo');report.checks.push('a new actual App Server resumes the same original thread and accepts an explicit new message after crash');report.result='pass';report.native_reply_writes=replyWrites;report.new_threads=threadCreates;
}catch(error){report.result='failed';report.error=(error as Error).message;process.exitCode=1;}
finally{for(const close of cleanup)await close();await writeFile('experiments/dev-24/evidence/live-crash-2026-12-07.json',JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report));
