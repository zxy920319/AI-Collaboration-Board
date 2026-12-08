import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localFixture} from '../../apps/api/test/local-fixture.ts';
import {openStore} from '../../apps/api/src/local/store.ts';
const previous=JSON.parse(await readFile('experiments/dev-24/evidence/live-product-2026-12-07.json','utf8'));
const cleanup:Array<()=>any>=[];
const report:any={date:'2026-12-07',source:'persisted real provider approval and input records',provider_invoked:false};
try{
 const f=await localFixture({after:(fn:any)=>cleanup.push(fn)} as any,Date.now,undefined,{store:openStore(join(previous.data_directory,'live-api.sqlite'))});
 const response=await f.read('/sessions/'+previous.session_id+'/reply-history?limit=100');assert.equal(response.statusCode,200,response.body);
 const records=response.json().data;
 const command=records.find((r:any)=>r.decision==='approve_once'&&r.operation_display?.includes('LIVE-APPROVAL-ACK'));
 const answer=records.find((r:any)=>r.decision==='answer'&&r.answers.some((a:any)=>a.value==='Keep'));
 assert.ok(command);assert.ok(answer);assert.ok(command.provider_request_id);assert.ok(command.thread_id);assert.ok(command.turn_id);
 assert.equal(command.local_write_recorded,true);assert.equal(answer.local_write_recorded,true);assert.ok(answer.questions[0].prompt);
 assert.equal(command.status,'unknown');report.result='pass';report.records=records.length;report.preserved=['original command','provider request/thread/turn identity','original question','original answer','local write evidence'];
}catch(error){report.result='failed';report.error=(error as Error).message;process.exitCode=1;}
finally{for(const close of cleanup)await close();await writeFile('experiments/dev-25/evidence/real-reply-history-2026-12-07.json',JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report));
