import {buildLocalApp} from '../../api/src/local/app.ts';
import {flushAllReports} from '../src/outbox-worker.ts';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {localFixture} from '../../api/test/local-fixture.ts';
import {publishBridge} from '../../api/src/local/bridge-file.ts';
import {protect} from '../src/profile.ts';
const execute=promisify(execFile);
test('default Codex CLI needs no profile or project config and isolates native sessions',{skip:process.platform!=='win32'},async t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-default-')),agents=join(root,'agents');t.after(()=>rmSync(root,{recursive:true,force:true}));
 const f=await localFixture(t,Date.now,undefined,{codexConnection:{detect:()=>({binary:'C:/Codex/codex.exe',version:'test',auth:'authenticated'}),installSkill:()=>{},saveAuthorization:value=>{const folder=join(agents,'codex');mkdirSync(folder,{recursive:true});writeFileSync(join(folder,'credential.dpapi'),protect(Buffer.from(JSON.stringify({version:2,agent_id:value.agentId,credential:value.credential})),false));}}});
 let status=(await f.read('/local/codex-connection')).json().data;assert.equal((await f.write('POST','/local/codex-connection',{confirm_all_projects:true},status.etag)).statusCode,200);
 const origin=await f.app.listen({host:'127.0.0.1',port:0});t.after(publishBridge(root,origin));
 const p=(await f.write('POST','/projects',{name:'New project',key:'NEWCLI',default_ticket_type:'general'})).json().data;
 const c=(await f.write('POST','/projects/'+p.id+'/tickets',{title:'Only title is enough',type:'general',completion_gate:'work_completed',priority:'P2'})).json().data;
 const env={...process.env,WITCHUP_DATA_DIR:root,WITCHUP_AGENT_DIR:agents};delete env.WITCHUP_PROJECT;
 const call=async(args:string[],session?:string)=>{const result=await execute(process.execPath,['--experimental-strip-types',fileURLToPath(new URL('../src/main.ts',import.meta.url)),...args],{env:{...env,...(session?{CODEX_THREAD_ID:session}:{})},windowsHide:true});return JSON.parse(result.stdout);};
 assert.equal((await call(['status'])).connected,true);assert.equal(f.store.db.prepare('SELECT count(*) n FROM collaboration_sessions').get()!.n,0);
 const a='01900000-0000-7000-8000-000000000001',b='01900000-0000-7000-8000-000000000002';
 assert.equal((await call(['ticket',c.id],a)).id,c.id);assert.equal((await call(['ticket',c.id],b)).id,c.id);assert.equal((await call(['ticket',c.id],a)).id,c.id);
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM collaboration_sessions').get()!.n,2);
 const native=f.store.db.prepare('SELECT record FROM collaboration_sessions ORDER BY rowid').all().map(row=>JSON.parse(String(row.record)));assert.equal(native[0].thread_id,a);assert.equal(native[1].thread_id,b);
 let current=(await f.read('/tickets/'+c.id)).json().data;await f.write('PATCH','/tickets/'+c.id,{definition:{description:'Offline report task',scope:[],out_of_scope:[],acceptance:[{id:'AC-1',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]}},current.etag);
 await call(['context',c.id],a);await call(['claim',c.id],a);await call(['context',c.id],a);
 const report=join(root,'workspace.json');writeFileSync(report,JSON.stringify({host_label:'host',workspace_label:'logical',workspace_mode:'logical',checks_summary:'Checked'}));const started=await call(['start',c.id,'--from-file',report],a);
 await f.app.close();const progress=join(root,'progress.json');writeFileSync(progress,JSON.stringify({summary:'Authorized work continued while service was unavailable'}));
 const queued=await call(['progress',started.execution.id,'--from-file',progress],a);assert.equal(queued.queued,true);assert.equal(queued.delivered,false);
 const restarted=buildLocalApp({store:f.store,pairingCode:'f'.repeat(64),tokenPepper:'e'.repeat(64)});const nextOrigin=await restarted.listen({host:'127.0.0.1',port:0});t.after(()=>restarted.close());t.after(publishBridge(root,nextOrigin));
 const drained=await flushAllReports({directory:agents,dataDirectory:root});assert.equal(drained.delivered,1);const row=f.store.db.prepare('SELECT record FROM execution_progress WHERE execution_id=? ORDER BY sequence DESC LIMIT 1').get(started.execution.id)!;assert.equal(JSON.parse(String(row.record)).summary,'Authorized work continued while service was unavailable');


});

test('concurrent native project caches retain every project and instruction ack resolves the project ID',{skip:process.platform!=='win32',timeout:90000},async t=>{
 const {knownBindings}=await import('../src/profile.ts');const root=mkdtempSync(join(tmpdir(),'witchup-concurrent-native-')),agents=join(root,'agents');t.after(()=>rmSync(root,{recursive:true,force:true}));
 const f=await localFixture(t,Date.now,undefined,{codexConnection:{detect:()=>({binary:'owned',version:'test',auth:'authenticated'}),installSkill:()=>{},saveAuthorization:value=>{const folder=join(agents,'codex');mkdirSync(folder,{recursive:true});writeFileSync(join(folder,'credential.dpapi'),protect(Buffer.from(JSON.stringify({version:2,agent_id:value.agentId,credential:value.credential})),false));}}});let status=(await f.read('/local/codex-connection')).json().data;await f.write('POST','/local/codex-connection',{confirm_all_projects:true},status.etag);
 const project=(await f.write('POST','/projects',{name:'First',key:'CACHEA',default_ticket_type:'general'})).json().data,other=(await f.write('POST','/projects',{name:'Second',key:'CACHEB',default_ticket_type:'general'})).json().data;
 const cards=[];for(const p of [project,other])cards.push((await f.write('POST','/projects/'+p.id+'/tickets',{title:'Read authorized task',type:'general',completion_gate:'work_completed',priority:'P2'})).json().data);
 let instruction=(await f.read('/projects/'+project.id+'/instruction')).json().data;instruction=(await f.write('PATCH','/projects/'+project.id+'/instruction',{body:'Current instruction to acknowledge'},instruction.etag)).json().data;await f.write('POST','/projects/'+project.id+'/instruction/publish',{change_note:'v1'},instruction.etag);instruction=(await f.read('/projects/'+project.id+'/instruction')).json().data.published;
 const origin=await f.app.listen({host:'127.0.0.1',port:0});t.after(publishBridge(root,origin));const env={...process.env,WITCHUP_DATA_DIR:root,WITCHUP_AGENT_DIR:agents};delete env.WITCHUP_PROJECT;
 const call=async(args:string[],session:string)=>JSON.parse((await execute(process.execPath,['--experimental-strip-types',fileURLToPath(new URL('../src/main.ts',import.meta.url)),...args],{env:{...env,CODEX_THREAD_ID:session},windowsHide:true})).stdout);
 for(let i=1;i<=3;i++){const native='019b0000-0000-7000-8000-00000000000'+i;await Promise.all(cards.map(c=>call(['ticket',c.id],native)));const cached=knownBindings({directory:agents,dataDirectory:root},'codex').filter(c=>c.sessionKey==='CODEX_THREAD_ID:'+native);assert.equal(cached.length,2,'A shared native session must retain both project caches');}
 const acknowledgment=await call(['instruction-ack',project.id,'--revision',String(instruction.revision),'--sha256',instruction.sha256],'019b0000-0000-7000-8000-000000000001');assert.equal(acknowledgment.project_id,project.id);
});
