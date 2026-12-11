import {contentHash} from '../src/local/canonical.ts';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {localFixture} from './local-fixture.ts';
import {contractSchemas} from '../src/local/schemas.ts';
import {grantDirectory} from '../src/local/files.ts';
const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
for(const mode of ['prepared','local','recovered'])test(mode==='recovered'?'recovers an existing first-parent merge with the exact ticket result':mode==='local'?'explicit local gate does not re-observe unavailable Git even when an earlier merge receipt exists':'only verified Git integration completes code work; stale target and fabricated reports cannot pass',async t=>{
 const cwd=mkdtempSync(join(tmpdir(),'witchup-merge-')),git=(...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',windowsHide:true}).trim();
 git('init','-b','main');git('config','user.name','Witchup Test');git('config','user.email','test@example.invalid');writeFileSync(join(cwd,'work.txt'),'base');git('add','.');git('commit','-m','base');const base=git('rev-parse','HEAD');git('checkout','-b','ticket/one');writeFileSync(join(cwd,'work.txt'),'result');git('commit','-am','result');const result=git('rev-parse','HEAD');
 const f=await localFixture(t);let p=(await f.write('POST','/projects',{name:'Merge',key:'MERGE',default_ticket_type:'code'})).json().data;
 const grant=grantDirectory(f.store,cwd,'read_write');p=(await f.write('PATCH','/projects/'+p.id,{directory_grant_id:grant,repository:{canonical_url:pathToFileURL(cwd).href,integration_branch:'main'}},p.etag)).json().data;
 let c=(await f.write('POST','/projects/'+p.id+'/tickets',{title:'Merge work',type:'code',definition,completion_gate:'work_completed',priority:'P2'})).json().data;
 c=(await f.write('PATCH','/tickets/'+c.id,{assignee:{kind:'owner',id:f.store.identity.owner_id},session_id:null},c.etag)).json().data;
 let snapshot=(await f.read('/tickets/'+c.id+'/context')).json().data;
 const started=await f.write('POST','/tickets/'+c.id+'/start',{snapshot_id:snapshot.snapshot_id,expected_assignment_epoch:c.assignment_epoch,workspace_report:{host_label:'host',workspace_label:cwd,repository_id:p.repository.id,repository_identity_match:true,branch:'ticket/one',base_commit:base,dirty:false,checks_summary:'Tests pass'}},c.etag);assert.equal(started.statusCode,201,started.body);c=started.json().data.ticket;const e=started.json().data.execution;
 const complete={snapshot_id:snapshot.snapshot_id,expected_assignment_epoch:c.assignment_epoch,summary:'Done',acceptance_results:[{id:'AC',status:'pass',evidence:'Verified work'}],result:{repository_id:p.repository.id,base_commit:base,result_commit:result,changed_paths:['work.txt'],artifact_refs:[],tests:[{command:'test',result:'pass',observed_at:new Date().toISOString(),evidence:'Pass'}],unverified:[],handoff_summary:'Ready'}};
 assert.equal((await f.write('POST','/executions/'+e.id+'/complete',complete,c.etag)).statusCode,409);
 const integration='/tickets/'+c.id+'/integration';
 const preparation={snapshot_id:snapshot.snapshot_id,result_commit:result,tests:complete.result.tests};
 let leaseId:string;
 if(mode!=='recovered'){
  const prepare=await f.write('POST',integration+'/prepare',preparation,c.etag);assert.equal(prepare.statusCode,201,prepare.body);leaseId=prepare.json().data.id;
  const fake=await f.write('POST',integration+'/verify',{lease_id:leaseId,merge_commit:result},c.etag);assert.equal(fake.statusCode,409,fake.body);
 }
 git('checkout','main');git('merge','--no-ff','ticket/one','-m','merge ticket');const merged=git('rev-parse','HEAD');
 if(mode==='recovered'){
  const normal=await f.write('POST',integration+'/prepare',preparation,c.etag);assert.equal(normal.statusCode,409,normal.body);
  git('commit','--allow-empty','-m','later main commit');
  const wrongTip=await f.write('POST',integration+'/prepare',{...preparation,existing_merge_commit:result},c.etag);assert.equal(wrongTip.statusCode,409,wrongTip.body);
  const wrongMethod=await f.write('POST',integration+'/prepare',{...preparation,existing_merge_commit:merged,merge_method:'squash'},c.etag);assert.equal(wrongMethod.statusCode,409,wrongMethod.body);
  const recovered=await f.write('POST',integration+'/prepare',{...preparation,existing_merge_commit:merged},c.etag);assert.equal(recovered.statusCode,201,recovered.body);
  const lease=recovered.json().data;
  assert.equal(lease.target_before,base);leaseId=lease.id;
  const readback=(await f.read(integration)).json().data.prepared;
  assert.deepEqual(readback,lease);
  const openapi=JSON.parse(readFileSync(new URL('../../../AI-Collaboration-Board-Docs/contracts/openapi.json',import.meta.url),'utf8'));
  const {$id,...runtimeLease}=contractSchemas.IntegrationLease as {$id:string;properties:Record<string,{pattern?:string}>};
  assert.deepEqual(runtimeLease,openapi.components.schemas.IntegrationLease);
  const extra=Object.keys(lease).filter(key=>!Object.hasOwn(runtimeLease.properties,key));
  assert.deepEqual(extra,[]);
  assert.match(lease.existing_merge_commit,new RegExp(runtimeLease.properties.existing_merge_commit!.pattern!));
  assert.equal(lease.existing_merge_commit,merged);
 }
 const verified=await f.write('POST','/tickets/'+c.id+'/integration/verify',{lease_id:leaseId!,merge_commit:merged},c.etag);assert.equal(verified.statusCode,201,verified.body);assert.equal(verified.json().data.verification.target_commit,merged);
 if(mode==='local'){
  c=(await f.read('/tickets/'+c.id)).json().data;
  c=(await f.write('PATCH','/tickets/'+c.id,{completion_gate:'work_completed'},c.etag)).json().data;
  snapshot=(await f.read('/tickets/'+c.id+'/context')).json().data;
  const ack=await f.write('POST','/executions/'+e.id+'/ack',{expected_assignment_epoch:c.assignment_epoch,snapshot_id:snapshot.snapshot_id,workspace_report:e.workspace_report},c.etag);assert.equal(ack.statusCode,200,ack.body);
  complete.snapshot_id=snapshot.snapshot_id;
  git('checkout','ticket/one');git('branch','-D','main'); // This temporary test repository no longer exposes the verified target.
 }
 const latest=(await f.read('/tickets/'+c.id)).json().data;const done=await f.write('POST','/executions/'+e.id+'/complete',complete,latest.etag);assert.equal(done.statusCode,200,done.body);assert.equal(done.json().data.ticket.state,'done');
 const finished=(await f.read('/tickets/'+c.id)).json().data;
 const revoke=await f.write('POST','/tickets/'+c.id+'/integration/revoke',{receipt_id:verified.json().data.id,confirm_invalidated:true,reason:'Result was reverted',evidence:'Regression confirmed after revert'},finished.etag);assert.equal(revoke.statusCode,200,revoke.body);assert.equal(revoke.json().data.state,'todo');
 assert.equal((await f.read('/tickets/'+c.id+'/completions')).json().data.length,1);const exported=await f.read('/workspace/export');assert.equal(exported.statusCode,200,exported.body);const target=await localFixture(t),bundle=exported.json().data,restored=await target.write('POST','/workspace/import/apply',{preview_hash:contentHash(bundle),import_bundle:bundle});assert.equal(restored.statusCode,200,restored.body);assert.equal(target.store.db.prepare('SELECT count(*) n FROM merge_leases').get()!.n,0);

});
