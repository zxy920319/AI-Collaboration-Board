import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {grantDirectory,revokeDirectory} from '../src/local/files.ts';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';

async function fixture(t:any,scopes=['read','plan:write']){
  const f=await localFixture(t);
  const project=(await f.write('POST','/projects',{name:'Headless',key:'HEADLESS',default_ticket_type:'general'})).json().data;
  const agent=(await f.write('POST','/agents',{name:'Editor'})).json().data;
  const parent=(await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:project.id,scopes}]})).json().data;
  async function bind(key:string){
    const r=await f.app.inject({method:'POST',url:'/api/v1/local/agent/bind',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+parent.token_secret},payload:{session_key:key,project_id:project.id}});
    assert.equal(r.statusCode,200,r.body);return r.json().data;
  }
  const first=await bind('first');
  const call=(method:'GET'|'POST'|'PATCH',path:string,body?:object,etag?:string,key=randomUUID(),secret=first.token_secret)=>f.app.inject({method,url:'/api/v1'+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+secret,'x-planning-reason':encodeURIComponent('User requested headless project management'),'idempotency-key':key,...(etag?{'if-match':etag}:{})},...(body?{payload:body}:{})});
  return {...f,project,agent,parent,bind,call};
}

test('planning sessions continue a draft in a new conversation and publish without exposing drafts to readers',async t=>{
  const f=await fixture(t),base='/projects/'+f.project.id;
  const created=await f.call('POST',base+'/specs',{title:'Working draft',body:'Draft one'});
  assert.equal(created.statusCode,201,created.body);
  const spec=created.json().data;
  assert.equal(spec.draft_body,'Draft one');
  const second=await f.bind('second');
  assert.equal((await f.call('GET','/specs/'+spec.id,undefined,undefined,undefined,second.token_secret)).json().data.draft_body,'Draft one');
  const updated=await f.call('PATCH','/specs/'+spec.id,{body:'Draft two'},spec.etag,undefined,second.token_secret);
  assert.equal(updated.statusCode,200,updated.body);
  assert.equal((await f.call('PATCH','/specs/'+spec.id,{body:'Lost edit'},spec.etag)).statusCode,412);
  const publish=await f.call('POST','/specs/'+spec.id+'/publish',{change_note:'User approved'},updated.json().data.etag);
  assert.equal(publish.statusCode,200,publish.body);
  const revision=(await f.call('GET','/specs/'+spec.id+'/revisions/1')).json().data;
  assert.equal(revision.body,'Draft two');assert.equal(revision.actor_id,f.agent.id);
  const current=(await f.call('GET','/specs/'+spec.id)).json().data;
  assert.equal((await f.call('PATCH','/specs/'+spec.id,{body:'Private next draft'},current.etag)).statusCode,200);
  f.store.db.prepare('UPDATE token_grants SET scopes=? WHERE token_id=?').run(JSON.stringify(['read']),f.parent.id);
  const reader=(await f.call('GET','/specs/'+spec.id)).json().data;
  assert.equal(reader.draft_body,null);
  assert.equal((await f.call('PATCH','/specs/'+spec.id,{body:'Forbidden'},reader.etag)).statusCode,403);
  assert.equal((await f.call('GET','/specs/'+spec.id+'/revisions/1')).json().data.body,'Draft two');
});

test('headless instructions publication requires an explicit grant and preserves actor and concurrency evidence',async t=>{
  const f=await fixture(t),path='/projects/'+f.project.id+'/instruction';
  const before=(await f.call('GET',path)).json().data;
  const draft=await f.call('PATCH',path,{body:'Confirmed project requirements'},before.etag);
  assert.equal(draft.statusCode,200,draft.body);
  assert.equal(draft.json().data.draft_body,'Confirmed project requirements');
  assert.equal((await f.call('POST',path+'/publish',{change_note:'Approved'},draft.json().data.etag)).statusCode,403);
  f.store.db.prepare('UPDATE token_grants SET scopes=? WHERE token_id=?').run(JSON.stringify(['read','plan:write','instruction:publish']),f.parent.id);
  const published=await f.call('POST',path+'/publish',{change_note:'Explicit user authorization'},draft.json().data.etag);
  assert.equal(published.statusCode,200,published.body);
  const revision=(await f.call('GET',path+'/revisions/1')).json().data;
  assert.equal(revision.actor_id,f.agent.id);
  assert.equal(revision.body,'Confirmed project requirements');
  const event=f.store.db.prepare("SELECT payload FROM hierarchy_events WHERE object_id=? AND action='instruction.published'").get(f.project.id)!;
  const audit=JSON.parse(String(event.payload));assert.equal(audit.actor_id,f.agent.id);assert.ok(audit.session_id);assert.equal(audit.source,'session');
  assert.equal((await f.call('PATCH',path,{body:'Stale'},before.etag)).statusCode,412);
});

test('headless project organization and references retain state guards, isolation, replay and revocation',async t=>{
  const f=await fixture(t),base='/projects/'+f.project.id;
  const node=await f.call('POST',base+'/nodes',{title:'Work'});assert.equal(node.statusCode,201,node.body);
  const n=node.json().data;
  assert.equal((await f.call('GET','/nodes/'+n.id)).json().data.title,'Work');
  let changed=await f.call('PATCH','/nodes/'+n.id,{archived:true},n.etag);assert.equal(changed.statusCode,200,changed.body);
  changed=await f.call('PATCH','/nodes/'+n.id,{archived:false},changed.json().data.etag);assert.equal(changed.statusCode,200,changed.body);
  const input={title:'Source',attachment_id:null,kind:'url',locator:'https://example.com/requirements',access_condition:'public',provenance:'User supplied',language:'en'},key=randomUUID();
  const created=await f.call('POST',base+'/references',input,undefined,key);assert.equal(created.statusCode,201,created.body);
  const ref=created.json().data;
  assert.equal((await f.call('POST',base+'/references',input,undefined,key)).json().data.id,ref.id);
  let edited=await f.call('PATCH','/references/'+ref.id,{title:'Updated',archived:true},ref.etag);assert.equal(edited.statusCode,200,edited.body);
  assert.equal((await f.call('PATCH','/references/'+ref.id,{archived:false},edited.json().data.etag)).statusCode,200);
  const project=(await f.call('GET',base)).json().data;
  assert.equal((await f.call('PATCH',base,{description:'Saved without a browser'},project.etag)).statusCode,200);
  const foreign=(await f.write('POST','/projects',{name:'Other',key:'OTHER',default_ticket_type:'general'})).json().data;
  assert.equal((await f.call('POST','/projects/'+foreign.id+'/nodes',{title:'Hidden'})).statusCode,404);
  assert.equal((await f.write('POST','/tokens/'+f.parent.id+'/revoke',{reason:'Withdraw'},f.parent.etag)).statusCode,200);
  assert.equal((await f.call('GET','/references/'+ref.id)).statusCode,401);
});

test('workspace project creation requires a global explicit grant and uses per-session idempotency',async t=>{
  const f=await fixture(t,['read','plan:write','project:create']);
  const input={name:'Created headlessly',key:'NEWPROJECT',default_ticket_type:'general'};
  assert.equal((await f.call('POST','/projects',input)).statusCode,403);
  f.store.db.prepare("INSERT INTO local_agent_connections VALUES('codex',?,?,1,1,?)").run(f.agent.id,f.parent.id,JSON.stringify(['read','plan:write','project:create']));
  const key=randomUUID(),created=await f.call('POST','/projects',input,undefined,key);
  assert.equal(created.statusCode,201,created.body);
  const id=created.json().data.id;
  const createdProject=(await f.call('GET','/projects/'+id)).json().data;assert.equal(createdProject.name,input.name);
  assert.equal((await f.call('PATCH','/projects/'+id,{description:'Wrong bound project'},createdProject.etag)).statusCode,404);
  assert.equal((await f.call('POST','/projects',input,undefined,key)).json().data.id,id);
  assert.equal((await f.call('GET','/projects/'+id+'/instruction')).statusCode,404,'document access requires a session bound to the new project');
  const activity=(await f.read('/projects/'+id+'/activity')).json().data;
  assert.ok(activity.some((event:any)=>event.actor_id===f.agent.id));
});

test('a delegated review is versioned, attributed to the reviewer and creates one linked improvement task',async t=>{
  const f=await fixture(t),base='/projects/'+f.project.id;
  const definition={description:'Original work',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
  const task=(await f.call('POST',base+'/tickets',{title:'Original',type:'general',definition})).json().data;
  const retro=(await f.call('POST',base+'/retrospectives',{scope:'ticket',ticket_id:task.id,title:'Review',body:'Observed issue',source_ids:[task.id],user_instruction:'User requested retrospective'})).json().data;
  const recorded=await f.call('PATCH','/retrospectives/'+retro.id,{state:'recorded',receipt:'Record observation'},retro.etag);
  assert.equal(recorded.statusCode,200,recorded.body);
  const candidateResponse=await f.call('POST',base+'/knowledge-candidates',{retro_id:retro.id,retro_revision:recorded.json().data.revision,proposal_key:'headless-action',title:'Improve',body:'Fix observed issue',future_use:'Avoid recurrence',applicability:{module:'CLI',change_type:'Fix',version:'Current'},evidence:['Actual observation'],assumptions:[],suggested_classification:'improvement',change_type:'add',replaces:[]});
  assert.equal(candidateResponse.statusCode,201,candidateResponse.body);
  const candidate=candidateResponse.json().data,path='/knowledge-candidates/'+candidate.id+'/review';
  const review={decision:'approve',classification:'improvement',target:null,receipt:'User explicitly approved this candidate version'};
  assert.equal((await f.call('POST',path,review,candidate.etag)).statusCode,403);
  f.store.db.prepare('UPDATE token_grants SET scopes=? WHERE token_id=?').run(JSON.stringify(['read','plan:write','review:write']),f.parent.id);
  const approved=await f.call('POST',path,review,candidate.etag);
  assert.equal(approved.statusCode,200,approved.body);assert.equal(approved.json().data.approval.actor_id,f.agent.id);
  const input={candidate_id:candidate.id,action_key:'approved-action',parent_ticket_id:task.id,node_id:null,title:'Improvement',type:'general',definition,completion_gate:'work_completed',priority:'P2'};
  const action=await f.call('POST','/retrospectives/'+retro.id+'/actions',input,approved.json().data.etag);
  assert.equal(action.statusCode,201,action.body);
  assert.equal((await f.call('POST','/retrospectives/'+retro.id+'/actions',input,approved.json().data.etag)).json().data.id,action.json().data.id);
  assert.equal((await f.call('GET','/knowledge-candidates/'+candidate.id)).json().data.implementation.actor_id,f.agent.id);
});

test('owner can update optional management grants without new credentials and old sessions lose withdrawn publication rights',async t=>{
  let credential='';
  const f=await localFixture(t,Date.now,undefined,{codexConnection:{verifyAccess:async()=>true,detect:()=>({binary:'codex',version:'test',auth:'authenticated'}),saveAuthorization:value=>{credential=value.credential;},installSkill:()=>{}}});
  let status=(await f.read('/local/codex-connection')).json().data;
  let connected=await f.write('POST','/local/codex-connection',{confirm_all_projects:true,management_scopes:['instruction:publish']},status.etag);
  assert.equal(connected.statusCode,200,connected.body);assert.ok(connected.json().data.scopes.includes('instruction:publish'));
  const original=credential;
  const project=(await f.write('POST','/projects',{name:'Future',key:'FUTURE',default_ticket_type:'general'})).json().data;
  const bound=await f.app.inject({method:'POST',url:'/api/v1/local/agent/bind',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+credential},payload:{session_key:'existing',project_id:project.id}});
  assert.equal(bound.statusCode,200,bound.body);
  status=(await f.read('/local/codex-connection')).json().data;
  const updated=await f.write('POST','/local/codex-connection',{confirm_all_projects:true,management_scopes:[]},status.etag);
  assert.equal(updated.statusCode,200,updated.body);assert.equal(credential,original);assert.ok(!updated.json().data.scopes.includes('instruction:publish'));
  const denied=await f.app.inject({method:'POST',url:'/api/v1/projects/'+project.id+'/instruction/publish',headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+bound.json().data.token_secret,'idempotency-key':randomUUID(),'if-match':'"old"'},payload:{change_note:'Previously allowed'}});
  assert.equal(denied.statusCode,403,denied.body);
  assert.equal((await f.write('POST','/local/codex-connection',{confirm_all_projects:true,management_scopes:['review:write']},status.etag)).statusCode,412);
});

test('a planning session can observe only its project directory grant and can unlink a revoked source',async t=>{
  const f=await fixture(t),prefix=join(tmpdir(),'witchup-headless-ref-'),root=mkdtempSync(prefix);
  t.after(()=>{assert.ok(root.startsWith(prefix));rmSync(root,{recursive:true,force:true});});
  writeFileSync(join(root,'source.txt'),'Private file stays on disk');
  const grant=grantDirectory(f.store,root);
  const base='/projects/'+f.project.id;
  const body={title:'Local reference',kind:'url',locator:'https://example.com/local-source',attachment_id:null,access_condition:'Existing project grant',provenance:'User supplied',language:'en',local_source:{directory_grant_id:grant,relative_path:'source.txt'}};
  assert.equal((await f.call('POST',base+'/references',body)).statusCode,403);
  const project=(await f.read(base)).json().data;
  assert.equal((await f.write('PATCH',base,{directory_grant_id:grant},project.etag)).statusCode,200);
  const saved=await f.call('POST',base+'/references',body);assert.equal(saved.statusCode,201,saved.body);
  assert.equal(saved.json().data.availability,'available');assert.ok(!saved.body.includes('Private file stays on disk'));
  const checked=await f.call('POST','/references/'+saved.json().data.id+'/check-source',{},saved.json().data.etag);
  assert.equal(checked.statusCode,200,checked.body);
  revokeDirectory(f.store,grant);
  assert.equal((await f.call('POST','/references/'+saved.json().data.id+'/check-source',{},checked.json().data.etag)).statusCode,403);
  const detached=await f.call('PATCH','/references/'+saved.json().data.id,{local_source:null},checked.json().data.etag);
  assert.equal(detached.statusCode,200,detached.body);assert.equal(detached.json().data.local_source,null);
});
