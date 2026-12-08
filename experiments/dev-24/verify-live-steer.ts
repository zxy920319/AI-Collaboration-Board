import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localFixture} from '../../apps/api/test/local-fixture.ts';
import {openStore} from '../../apps/api/src/local/store.ts';
import {codexExecutable} from '../../apps/api/src/local/codex/broker.ts';
const previous=JSON.parse(await readFile('experiments/dev-24/evidence/live-product-2026-12-07.json','utf8'));
const cleanup:Array<()=>any>=[];const report:any={date:'2026-12-07',real_provider:true,checks:[]};
try{
 const f=await localFixture({after:(fn:any)=>cleanup.push(fn)} as any,Date.now,undefined,{store:openStore(join(previous.data_directory,'live-api.sqlite')),native:{binary:codexExecutable(previous.data_directory),dataDirectory:previous.data_directory,pickDirectory:async()=>previous.workspace}});
 const read=async(path:string)=>{const response=await f.read(path);assert.equal(response.statusCode,200,response.body);return response.json().data;};
 let session=await read('/sessions/'+previous.session_id),card=await read('/tickets/'+previous.ticket_id);
 let result=await f.write('POST','/sessions/'+session.id+'/resume',{ticket_id:card.id,expected_thread_id:session.thread_id,expected_assignment_epoch:card.assignment_epoch},session.etag);assert.equal(result.statusCode,200,result.body);
 const context=await read('/tickets/'+card.id+'/context');session=await read('/sessions/'+session.id);
 const base={ticket_id:card.id,decision_id:null,expected_thread_id:session.thread_id,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id};
 result=await f.write('POST','/sessions/'+session.id+'/send',{...base,text:'Count from 1 to 200, each number on a separate line.',mode:'start',expected_turn_id:null},session.etag);assert.equal(result.statusCode,201,result.body);const turn=result.json().data.turn_id;
 const deadline=Date.now()+10000;while(Date.now()<deadline){session=await read('/sessions/'+session.id);if(session.runtime==='running')break;await new Promise(resolve=>setTimeout(resolve,100));}
 assert.equal(session.runtime,'running','Turn completed before the live steer probe');
 const wrong=await f.write('POST','/sessions/'+session.id+'/send',{...base,text:'Wrong turn probe',mode:'steer',expected_turn_id:'unrelated-turn'},session.etag);assert.equal(wrong.statusCode,409,wrong.body);
 session=await read('/sessions/'+session.id);
 const steered=await f.write('POST','/sessions/'+session.id+'/send',{...base,text:'Reply with exactly LIVE-STEER-ACK instead.',mode:'steer',expected_turn_id:turn},session.etag);assert.equal(steered.statusCode,201,steered.body);assert.equal(steered.json().data.turn_id,turn);
 report.checks.push('wrong expected turn is rejected while a real matching busy turn accepts steer');
 let observed=false;const until=Date.now()+120000;
 while(Date.now()<until){const history=await read('/sessions/'+session.id+'/history?limit=100');session=await read('/sessions/'+session.id);if(history.some((m:any)=>m.turn_id===turn&&m.role==='assistant'&&m.text.includes('LIVE-STEER-ACK'))&&['idle','turn_ended'].includes(session.runtime)){observed=true;break;}await new Promise(resolve=>setTimeout(resolve,1000));}
 assert.equal(observed,true);assert.equal((await read('/tickets/'+card.id)).state,'todo');report.checks.push('real steered response stays on original turn and does not complete the task');report.result='pass';
}catch(error){report.result='failed';report.error=(error as Error).message;process.exitCode=1;}
finally{for(const close of cleanup)await close();await writeFile('experiments/dev-24/evidence/live-steer-2026-12-07.json',JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report));
