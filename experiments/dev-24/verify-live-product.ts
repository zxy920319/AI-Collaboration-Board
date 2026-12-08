import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {localFixture} from '../../apps/api/test/local-fixture.ts';
import {openStore} from '../../apps/api/src/local/store.ts';
import {codexExecutable} from '../../apps/api/src/local/codex/broker.ts';
const auth=JSON.parse(await readFile('experiments/dev-24/evidence/provider-authorization-2026-12-07.json','utf8'));
assert.equal(auth.authenticated,true);
const workspace=await mkdtemp(join(tmpdir(),'acb-real-workspace-'));
const cleanup:Array<()=>any>=[];
const report:any={date:'2026-12-07',real_provider:true,directory_selection:'controlled dedicated workspace path',checks:[],workspace};
let f:any;
try{
 f=await localFixture({after:(fn:any)=>cleanup.push(fn)} as any,Date.now,undefined,{store:openStore(join(auth.home,'live-api.sqlite')),native:{binary:codexExecutable(auth.home),dataDirectory:auth.home,pickDirectory:async()=>workspace}});
 const write=async(method:any,path:string,body:any,etag?:string)=>{const response=await f.write(method,path,body,etag);assert.ok(response.statusCode<300,path+' '+response.body);return response.json().data;};
 const read=async(path:string)=>{const response=await f.read(path);assert.equal(response.statusCode,200,response.body);return response.json().data;};
 const p=await write('POST','/projects',{name:'Real provider acceptance',key:'LIVE',default_ticket_type:'general'});
 const a=await write('POST','/agents',{name:'Dedicated live acceptance'});
 let session=await write('POST','/projects/'+p.id+'/sessions',{agent_id:a.id,provider:'codex',binding_mode:'managed',directory_grant_id:null});
 const grant=await write('POST','/local/directories/pick',{purpose:'project',access:'read_write'});
 session=await write('PATCH','/sessions/'+session.id+'/binding',{thread_id:null,directory_grant_id:grant.id,mode:'managed',single_writer_confirmed:true},session.etag);
 report.checks.push({scenario:'actual authenticated App Server with verified workspace scope and managed binding',status:'pass'});
 let instruction=await read('/projects/'+p.id+'/instruction');
 instruction=await write('PATCH','/projects/'+p.id+'/instruction',{body:'Acceptance test. Work only in the dedicated test workspace. Follow the short task request.'},instruction.etag);
 await write('POST','/projects/'+p.id+'/instruction/publish',{change_note:'Acceptance requirements'},instruction.etag);
 let card=await write('POST','/projects/'+p.id+'/tickets',{title:'Real provider acceptance',type:'general',definition:{description:'Verify live local protocol',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Short acknowledgement',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'});
 card=await write('POST','/tickets/'+card.id+'/transition',{action:'prepare'},card.etag);
 let context=await read('/tickets/'+card.id+'/context');
 card=await write('POST','/tickets/'+card.id+'/claim',{session_id:session.id,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id},card.etag);
 context=await read('/tickets/'+card.id+'/context');session=await read('/sessions/'+session.id);
 const sent=await write('POST','/sessions/'+session.id+'/send',{ticket_id:card.id,decision_id:null,text:'Reply with exactly LIVE-ACK-1 on one short line.',mode:'start',expected_thread_id:session.thread_id,expected_turn_id:null,expected_assignment_epoch:card.assignment_epoch,snapshot_id:context.snapshot_id},session.etag);
 assert.equal(sent.status,'accepted');
 const deadline=Date.now()+120000;
 let history:any[]=[];
 while(Date.now()<deadline){
  history=await read('/sessions/'+session.id+'/history?limit=100');session=await read('/sessions/'+session.id);
  if(history.some(m=>m.role==='assistant'&&m.text.includes('LIVE-ACK-1'))&&['turn_ended','idle'].includes(session.runtime))break;
  if(session.runtime==='failed')throw Error('LIVE_TURN_FAILED');
  await new Promise(resolve=>setTimeout(resolve,1500));
 }
 assert.ok(history.some(m=>m.role==='assistant'&&m.text.includes('LIVE-ACK-1')),'Live response not observed');
 assert.equal((await read('/tickets/'+card.id)).state,'todo');
 report.checks.push({scenario:'real model send, trusted response projection and unchanged task state',status:'pass',thread_id:session.thread_id,turn_id:sent.turn_id});
 report.session_id=session.id;report.ticket_id=card.id;report.project_id=p.id;report.data_directory=auth.home;report.result='pass';
}catch(error){report.result='blocked_or_failed';report.error=(error as Error).message;process.exitCode=1;}
finally{for(const close of cleanup)await close();await writeFile('experiments/dev-24/evidence/live-product-2026-12-07.json',JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report));
