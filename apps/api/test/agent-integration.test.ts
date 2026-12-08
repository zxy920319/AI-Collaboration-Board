import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
import {grantDirectory} from '../src/local/files.ts';

async function scenario(t:TestContext,provider:'external'|'codex'){
 const cwd=mkdtempSync(join(tmpdir(),'witchup-auto-merge-'));t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const git=(...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',windowsHide:true}).trim();
 git('init','-b','main');git('config','user.name','Witchup Test');git('config','user.email','test@example.invalid');
 writeFileSync(join(cwd,'work.txt'),'base');git('add','.');git('commit','-m','base');const base=git('rev-parse','HEAD');
 git('checkout','-b','codex/auto');writeFileSync(join(cwd,'work.txt'),'result');git('commit','-am','result');const result=git('rev-parse','HEAD');
 const f=await localFixture(t);let p=(await f.write('POST','/projects',{name:'Auto merge',key:'AUTOMERGE',default_ticket_type:'code'})).json().data;
 const grant=grantDirectory(f.store,cwd,'read_write');p=(await f.write('PATCH','/projects/'+p.id,{directory_grant_id:grant,repository:{canonical_url:pathToFileURL(cwd).href,integration_branch:'main'}},p.etag)).json().data;
 const instructionPath='/projects/'+p.id+'/instruction';let instruction=(await f.read(instructionPath)).json().data;instruction=(await f.write('PATCH',instructionPath,{body:'Project rules'},instruction.etag)).json().data;await f.write('POST',instructionPath+'/publish',{change_note:'Initial rules'},instruction.etag);
 const agent=(await f.write('POST','/agents',{name:'AI'})).json().data;
 const parent=(await f.write('POST','/agents/'+agent.id+'/tokens',{project_grants:[{project_id:p.id,scopes:['read','claim','execution:start','execution:report','execution:complete']}]})).json().data;
 let credential:any;
 if(provider==='external'){
  const bound=await f.app.inject({method:'POST',url:'/api/v1/local/agent/bind',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+parent.token_secret},payload:{session_key:'native-conversation'}});
  assert.equal(bound.statusCode,200,bound.body);credential=bound.json().data;
 }else{
  const session=(await f.write('POST','/projects/'+p.id+'/sessions',{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
  credential=(await f.write('POST','/sessions/'+session.id+'/credentials',{token_id:parent.id})).json().data;
 }
 const send=(method:'GET'|'POST',path:string,body?:object,etag?:string)=>f.app.inject({method,url:'/api/v1'+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+credential.token_secret,'x-planning-reason':encodeURIComponent('User-authorized code integration'),'idempotency-key':randomUUID(),...(etag?{'if-match':etag}:{})},...(body?{payload:body}:{})});
 let c=(await f.write('POST','/projects/'+p.id+'/tickets',{title:'Automatically bound code work',type:'code',definition:{description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'merged',priority:'P2'})).json().data;
 let context=(await send('GET','/tickets/'+c.id+'/context')).json().data;
 const claimed=await send('POST','/tickets/'+c.id+'/claim',{session_id:credential.session_id,snapshot_id:context.snapshot_id,expected_assignment_epoch:c.assignment_epoch},c.etag);assert.equal(claimed.statusCode,201,claimed.body);c=claimed.json().data;
 context=(await send('GET','/tickets/'+c.id+'/context')).json().data;
 const started=await send('POST','/tickets/'+c.id+'/start',{snapshot_id:context.snapshot_id,expected_assignment_epoch:c.assignment_epoch,workspace_report:{host_label:'host',workspace_label:cwd,repository_id:p.repository.id,repository_identity_match:true,branch:'codex/auto',base_commit:base,dirty:false,checks_summary:'Validated code workspace'}},c.etag);
 assert.equal(started.statusCode,201,started.body);c=started.json().data.ticket;const execution=started.json().data.execution;
 const tests=[{command:'controlled integration fixture',result:'pass',observed_at:new Date().toISOString(),evidence:'Actual Git repository and API lifecycle'}];
 const prepare=()=>send('POST','/tickets/'+c.id+'/integration/prepare',{snapshot_id:context.snapshot_id,result_commit:result,tests},c.etag);
 return {...f,cwd,git,base,result,p,grant,send,c,context,execution,tests,prepare};
}

test('automatic external session integrates and completes code using only an existing project directory grant',async t=>{
 const f=await scenario(t,'external');
 const prepared=await f.prepare();assert.equal(prepared.statusCode,201,prepared.body);
 const lease=prepared.json().data;
 f.git('checkout','main');f.git('merge','--no-ff','codex/auto','-m','Merge automatic code work');const merged=f.git('rev-parse','HEAD');
 const verified=await f.send('POST','/tickets/'+f.c.id+'/integration/verify',{lease_id:lease.id,merge_commit:merged},f.c.etag);assert.equal(verified.statusCode,201,verified.body);
 const complete=await f.send('POST','/executions/'+f.execution.id+'/complete',{snapshot_id:f.context.snapshot_id,expected_assignment_epoch:f.c.assignment_epoch,summary:'Verified integrated result',acceptance_results:[{id:'AC',status:'pass',evidence:'Actual merge verified'}],result:{repository_id:f.p.repository.id,base_commit:f.base,result_commit:f.result,changed_paths:['work.txt'],artifact_refs:[],tests:f.tests,unverified:[],handoff_summary:'Integrated'}},f.c.etag);
 assert.equal(complete.statusCode,200,complete.body);assert.equal(complete.json().data.ticket.state,'done');
});

test('external project directory fallback rejects absent read-only and revoked grants; managed sessions keep their own boundary',async t=>{
 const f=await scenario(t,'external');
 f.store.db.prepare('UPDATE projects SET directory_grant_id=NULL WHERE id=?').run(f.p.id);assert.equal((await f.prepare()).statusCode,403);
 f.store.db.prepare('UPDATE projects SET directory_grant_id=? WHERE id=?').run(f.grant,f.p.id);
 f.store.db.prepare("UPDATE directory_grants SET access='read' WHERE id=?").run(f.grant);assert.equal((await f.prepare()).statusCode,403);
 f.store.db.prepare("UPDATE directory_grants SET access='read_write',revoked=1 WHERE id=?").run(f.grant);assert.equal((await f.prepare()).statusCode,403);
 f.store.db.prepare('UPDATE directory_grants SET revoked=0 WHERE id=?').run(f.grant);const restored=await f.prepare();assert.equal(restored.statusCode,201,restored.body);
 const managed=await scenario(t,'codex');const denied=await managed.prepare();assert.equal(denied.statusCode,403,denied.body);assert.equal(denied.json().error.code,'DIRECTORY_DENIED');
});
