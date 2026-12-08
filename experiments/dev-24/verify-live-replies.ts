import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localFixture} from '../../apps/api/test/local-fixture.ts';
import {openStore} from '../../apps/api/src/local/store.ts';
import {codexExecutable,createNativeCodexBroker} from '../../apps/api/src/local/codex/broker.ts';
const previous=JSON.parse(await readFile('experiments/dev-24/evidence/live-product-2026-12-07.json','utf8'));
const cleanup:Array<()=>any>=[];
let actualReplyWrites=0,answeredRequests=0;
const instrumented=new WeakSet();
const report:any={date:'2026-12-07',real_provider:true,checks:[]};
try{
 const f=await localFixture({after:(fn:any)=>cleanup.push(fn)} as any,Date.now,undefined,{store:openStore(join(previous.data_directory,'live-api.sqlite')),native:{binary:codexExecutable(previous.data_directory),dataDirectory:previous.data_directory,pickDirectory:async()=>previous.workspace,createBroker:options=>{
  const broker=createNativeCodexBroker(options),start=broker.start;
  broker.start=async()=>{const transport=await start();if(!instrumented.has(transport)){instrumented.add(transport);const reply=transport.reply;transport.reply=(wire,result)=>{actualReplyWrites++;reply(wire,result);};}return transport;};
  return broker;
 }}});
 const write=async(path:string,body:any,etag?:string)=>{const response=await f.write('POST',path,body,etag);assert.ok(response.statusCode<300,path+' '+response.body);return response.json().data;};
 const read=async(path:string)=>{const response=await f.read(path);assert.equal(response.statusCode,200,response.body);return response.json().data;};
 const replyOnce=async(request:any,payload:any)=>{
  const path='/sessions/'+previous.session_id+'/requests/'+request.id+'/reply',key=randomUUID();
  const first=await f.write('POST',path,payload,request.etag,key);assert.equal(first.statusCode,200,first.body);
  const writes=actualReplyWrites;
  const replay=await f.write('POST',path,payload,request.etag,key);assert.equal(replay.statusCode,200,replay.body);assert.equal(replay.json().data.id,first.json().data.id);
  const duplicate=await f.write('POST',path,payload,request.etag);assert.equal(duplicate.statusCode,409,duplicate.body);
  assert.equal(actualReplyWrites,writes);answeredRequests++;
 };
 let session=await read('/sessions/'+previous.session_id),card=await read('/tickets/'+previous.ticket_id);
 session=await write('/sessions/'+session.id+'/resume',{ticket_id:card.id,expected_assignment_epoch:card.assignment_epoch,expected_thread_id:session.thread_id},session.etag);
 assert.equal(session.thread_id,previous.checks[1].thread_id);
 report.checks.push({scenario:'restart resumes the original authenticated provider thread',status:'pass'});
 for(const [name,text]of [
  ['approval',"Run the shell command Write-Output 'LIVE-APPROVAL-ACK' using the native command tool. Request one-time approval through its approval flow before execution. Then report LIVE-APPROVAL-ACK."],
  ['input',"Use request_user_input to ask one question 'Acceptance choice?' with options 'Keep' and 'Stop'. After receiving the selection, reply with the selected value."]
 ]){
  session=await read('/sessions/'+session.id);card=await read('/tickets/'+card.id);
  const context=await read('/tickets/'+card.id+'/context');
  session=await read('/sessions/'+session.id);
  const sent=await write('/sessions/'+session.id+'/send',{ticket_id:card.id,decision_id:null,text,mode:'start',expected_thread_id:session.thread_id,expected_turn_id:null,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id},session.etag);
  const deadline=Date.now()+150000;let observed=false;
  while(Date.now()<deadline){
   const pending=await read('/sessions/'+session.id+'/requests?limit=100');
   for(const request of pending){
    report.requests??=[];report.requests.push({scenario:name,kind:request.kind,can_approve:request.can_approve,operation_display:request.operation_display,summary:request.summary});
    console.log(JSON.stringify({scenario:name,request_kind:request.kind,can_approve:request.can_approve,operation_display:request.operation_display}));
    const base={provider_request_id:request.provider_request_id,expected_thread_id:request.thread_id,expected_turn_id:request.turn_id};
    if(request.kind==='user_input'){
     await replyOnce(request,{...base,decision:'answer',answers:request.questions.map((q:any)=>({question_id:q.id,value:'Keep'}))});observed=true;
    }else{
     const display=request.operation_display??'';
     // Accept only this dedicated test's output-only command. Everything else is rejected.
     const safe=request.can_approve&&display.includes('Write-Output')&&display.includes('LIVE-APPROVAL-ACK')&&!/[;|&<>]/.test(display);
     await replyOnce(request,{...base,decision:safe?'approve_once':'reject',answers:[]});observed=safe;
    }
   }
   session=await read('/sessions/'+session.id);
   const history=await read('/sessions/'+session.id+'/history?limit=100');
   const turnSeen=history.some((m:any)=>m.turn_id===sent.turn_id&&m.role==='assistant');
   if(turnSeen&&['idle','turn_ended','failed'].includes(session.runtime))break;
   await new Promise(resolve=>setTimeout(resolve,1500));
  }
  report.checks.push({scenario:'actual native '+name+' request and reply',status:observed?'pass':'not_observed',runtime:session.runtime});
  if(!['idle','turn_ended'].includes(session.runtime))throw Error('LIVE_TURN_NOT_ENDED');
 }
 assert.equal(actualReplyWrites,answeredRequests);report.transport_reply_writes=actualReplyWrites;
 report.checks.push({scenario:'same-key replay and new-key duplicate never repeat actual native reply writes',status:'pass'});
 assert.equal((await read('/tickets/'+card.id)).state,'todo');report.result='completed_with_recorded_boundaries';
}catch(error){report.result='blocked_or_failed';report.error=(error as Error).message;process.exitCode=1;}
finally{for(const close of cleanup)await close();await writeFile('experiments/dev-24/evidence/live-replies-2026-12-07.json',JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report));
