import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createNativeCodexBroker,codexExecutable} from '../../apps/api/dist/local/codex/broker.js';
const auth=JSON.parse(await readFile('experiments/dev-24/evidence/provider-authorization-2026-12-07.json','utf8'));
const create=()=>createNativeCodexBroker({binary:codexExecutable(auth.home),dataDirectory:auth.home,onRequest:()=>{},onNotification:()=>{},onDisconnect:()=>{}});
let first=create(),second=create();const report={date:'2026-12-07',real_provider:true,model_invoked:false,checks:[]};
try{
 await first.start();assert.equal(await first.authState(),'authenticated');
 await assert.rejects(second.start(),/THREAD_WRITER_CONFLICT/);report.checks.push('second actual App Server writer is denied while original holds the dedicated product home');
 await first.close();second=create();await second.start();assert.equal(await second.authState(),'authenticated');report.checks.push('after original closes a new actual writer acquires the same authenticated product home');report.result='pass';
}finally{await first.close();await second.close();await writeFile('experiments/dev-24/evidence/live-singlewriter-2026-12-07.json',JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report));
