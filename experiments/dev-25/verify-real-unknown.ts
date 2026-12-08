import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localFixture} from '../../apps/api/test/local-fixture.ts';
import {openStore} from '../../apps/api/src/local/store.ts';
import {createNativeCodexBroker,codexExecutable} from '../../apps/api/src/local/codex/broker.ts';
const previous=JSON.parse(await readFile('experiments/dev-24/evidence/live-product-2026-12-07.json','utf8'));
const cleanup:Array<()=>any>=[];let calls=0,drop=true;
const report:any={date:'2026-12-07',real_provider:true,fault:'drop actual turn/start receipt after provider returns it',checks:[]};
async function setup(){return localFixture({after:(fn:any)=>cleanup.push(fn)} as any,Date.now,undefined,{store:openStore(join(previous.data_directory,'live-api.sqlite')),native:{binary:codexExecutable(previous.data_directory),dataDirectory:previous.data_directory,pickDirectory:async()=>previous.workspace,createBroker:options=>{
 const broker=createNativeCodexBroker(options),start=broker.start;const wrapped=new WeakSet();
 broker.start=async()=>{const transport=await start();if(!wrapped.has(transport)){wrapped.add(transport);const call=transport.call;transport.call=async(method,params)=>{if(method==='turn/start')calls++;const result=await call(method,params);if(method==='turn/start'&&drop){drop=false;throw Error('PROVIDER_RESPONSE_UNKNOWN');}return result;};}return transport;};return broker;
}}});}
let f:any;
const read=async(path:string)=>{const response=await f.read(path);assert.equal(response.statusCode,200,response.body);return response.json().data;};
const write=async(path:string,body:any,etag?:string)=>{const response=await f.write('POST',path,body,etag);assert.ok(response.statusCode<300,response.body);return response.json().data;};
async function resume(){const session=await read('/sessions/'+previous.session_id),card=await read('/tickets/'+previous.ticket_id);return write('/sessions/'+session.id+'/resume',{ticket_id:card.id,expected_thread_id:session.thread_id,expected_assignment_epoch:card.assignment_epoch},session.etag);}
try{
 f=await setup();let session=await resume();
 const baseline=await read('/tickets/'+previous.ticket_id+'/decision-context?session_id='+session.id);
 const decision=await write('/tickets/'+previous.ticket_id+'/decisions',{body:'Reply with exactly LIVE-UNKNOWN-ACK on one short line.',expected_assignment_epoch:baseline.assignment_epoch,session_id:session.id,snapshot_id:baseline.snapshot_id,binding_sha256:baseline.binding_sha256},baseline.ticket_etag);
 const card=await read('/tickets/'+previous.ticket_id);session=await read('/sessions/'+session.id);
 const payload={ticket_id:card.id,decision_id:decision.id,text:decision.body,mode:'start',expected_thread_id:session.thread_id,expected_turn_id:null,expected_assignment_epoch:card.assignment_epoch,snapshot_id:decision.snapshot_id},key=randomUUID(),path='/sessions/'+session.id+'/send';
 const sent=await f.write('POST',path,payload,session.etag,key);assert.equal(sent.json().error.code,'DELIVERY_UNKNOWN',sent.body);
 const deliveryId=sent.json().error.details.object_id;
 await f.write('POST',path,payload,session.etag,key);await f.write('POST',path,payload,session.etag);
 assert.equal(calls,1);report.checks.push('actual send receipt loss becomes unknown and repeated same/new keys make zero additional native sends');
 const deadline=Date.now()+120000;let observed=false;
 while(Date.now()<deadline){const messages=await read('/sessions/'+session.id+'/history?limit=100');session=await read('/sessions/'+session.id);if(messages.some((m:any)=>m.role==='assistant'&&m.text.includes('LIVE-UNKNOWN-ACK'))&&['idle','turn_ended'].includes(session.runtime)){observed=true;break;}await new Promise(resolve=>setTimeout(resolve,1500));}
 assert.equal(observed,true,'Actual provider response was not observed');
 for(const close of cleanup.splice(0))await close();f=await setup();
 const decisions=await read('/tickets/'+card.id+'/decisions?limit=20');assert.equal(decisions.find((d:any)=>d.id===decision.id).body,decision.body);
 let delivery=await read('/deliveries/'+deliveryId);assert.equal(delivery.status,'unknown');report.checks.push('service and database reopening retain the immutable original decision and unknown delivery');
 session=await resume();
 const reconciled=await f.write('POST','/deliveries/'+deliveryId+'/reconcile',{expected_thread_id:session.thread_id},delivery.etag);
 report.reconcile_http=reconciled.statusCode;report.reconcile_result=reconciled.json();
 assert.equal(reconciled.statusCode,200,reconciled.body);assert.ok(['unknown','accepted'].includes(reconciled.json().data.status));assert.equal(calls,1);
 report.checks.push('real read-only reconciliation returns its observed state without another model send');report.native_turn_start_calls=calls;report.result='pass';
}catch(error){report.result='failed';report.error=(error as Error).message;process.exitCode=1;}
finally{for(const close of cleanup.splice(0))await close();await writeFile('experiments/dev-25/evidence/real-unknown-2026-12-07.json',JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({result:report.result,checks:report.checks,reconcile_status:report.reconcile_result?.data?.status,error:report.error}));
