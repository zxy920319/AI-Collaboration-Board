import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash,randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
const checksum=(body:string)=>createHash('sha256').update(body).digest('hex');
const entry={kind:'skill',name:'Review sources',version:'1.0.0',source:'https://example.invalid/skills/review/1.0.0',content_sha256:checksum('Skill version one'),required:true,purpose:'Review the exact task sources',adapters:['codex']};
async function setup(t:Parameters<typeof localFixture>[0]){const f=await localFixture(t),project=(await f.write('POST','/projects',{name:'Tools',key:'TOOLS',default_ticket_type:'general'})).json().data,agent=(await f.write('POST','/agents',{name:'Codex'})).json().data,session=(await f.write('POST',`/projects/${project.id}/sessions`,{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data,parent=(await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:project.id,scopes:['read']}]})).json().data,credential=(await f.write('POST',`/sessions/${session.id}/credentials`,{token_id:parent.id})).json().data;
 const report=(observations:object[],revision:number,id=session.id)=>f.app.inject({method:'POST',url:`/api/v1/sessions/${id}/tool-reports`,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+credential.token_secret,'idempotency-key':randomUUID()},payload:{manifest_revision:revision,observations}});return {...f,project,agent,session,parent,credential,report};}
test('project tool requirements preserve immutable revisions and never imply observed readiness',async t=>{
 const f=await setup(t),path=`/projects/${f.project.id}/tools`;const initial=await f.read(path);assert.equal(initial.statusCode,200);assert.equal(initial.json().data.revision,0);assert.deepEqual(initial.json().data.entries,[]);
 const patched=await f.write('PATCH',path,{entries:[entry]},initial.json().data.etag);assert.equal(patched.statusCode,200);const manifest=patched.json().data;assert.equal(manifest.revision,1);assert.match(manifest.entries[0].id,/^[a-f0-9-]{36}$/);
 const check=(await f.write('POST',path+'/readiness',{session_id:f.session.id,manifest_revision:1})).json().data;assert.equal(check.required_ready,false);assert.equal(check.items[0].state,'unknown');assert.equal(check.source,'unobserved');
 const update={...entry,id:manifest.entries[0].id,version:'2.0.0',content_sha256:checksum('Skill version two')};await f.write('PATCH',path,{entries:[update]},manifest.etag);
 assert.equal((await f.read(path+'/revisions/1')).json().data.entries[0].version,'1.0.0');assert.equal((await f.write('POST',path+'/readiness',{session_id:f.session.id,manifest_revision:1})).statusCode,409);
});
test('session observations compute mismatches/authentication/applicability and cannot impersonate another session',async t=>{
 const f=await setup(t),path=`/projects/${f.project.id}/tools`,initial=(await f.read(path)).json().data;
 const manifest=(await f.write('PATCH',path,{entries:[entry,{...entry,kind:'mcp',name:'Source server',version:'3.0.0',source:'https://example.invalid/mcp/3.0.0',content_sha256:checksum('MCP package'),required:true},{...entry,name:'Optional helper',required:false}]},initial.etag)).json().data;
 const skill=manifest.entries.find((item:{name:string})=>item.name==='Review sources'),mcp=manifest.entries.find((item:{kind:string})=>item.kind==='mcp');
 let result=await f.report([{entry_id:skill.id,availability:'available',observed_version:'0.9.0',observed_sha256:skill.content_sha256,auth_state:'not_required'},{entry_id:mcp.id,availability:'available',observed_version:mcp.version,observed_sha256:mcp.content_sha256,auth_state:'missing'}],1);assert.equal(result.statusCode,201);let readiness=result.json().data.readiness;assert.equal(readiness.required_ready,false);assert.equal(readiness.items.find((item:{entry_id:string})=>item.entry_id===skill.id).state,'version_mismatch');assert.equal(readiness.items.find((item:{entry_id:string})=>item.entry_id===mcp.id).state,'auth_required');
 result=await f.report([{entry_id:skill.id,availability:'available',observed_version:skill.version,observed_sha256:skill.content_sha256,auth_state:'not_required'},{entry_id:mcp.id,availability:'available',observed_version:mcp.version,observed_sha256:mcp.content_sha256,auth_state:'authenticated'}],1);readiness=result.json().data.readiness;assert.equal(readiness.required_ready,true);assert.equal(readiness.source,'session_reported');assert.equal(readiness.items.filter((item:{state:string})=>item.state==='unknown').length,1);
 const other=(await f.write('POST',`/projects/${f.project.id}/sessions`,{agent_id:f.agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;assert.equal((await f.report([],1,other.id)).statusCode,403);
 assert.equal((await f.write('PATCH',path,{entries:[]},manifest.etag)).statusCode,200);assert.equal((await f.report([],1)).statusCode,409);
});

test('a local MCP that requires no authentication can match requirements without a fabricated login',async t=>{
 const f=await setup(t),path=`/projects/${f.project.id}/tools`,initial=(await f.read(path)).json().data;
 const manifest=(await f.write('PATCH',path,{entries:[{...entry,kind:'mcp',name:'Local MCP'}]},initial.etag)).json().data,e=manifest.entries[0];
 const result=await f.report([{entry_id:e.id,availability:'available',observed_version:e.version,observed_sha256:e.content_sha256,auth_state:'not_required'}],manifest.revision);assert.equal(result.statusCode,201);assert.equal(result.json().data.readiness.required_ready,true);assert.equal(result.json().data.readiness.items[0].auth_state,'not_required');
});
test('source credentials and mutable version labels are rejected and a session cannot change project requirements',async t=>{
 const f=await setup(t),path=`/projects/${f.project.id}/tools`,initial=(await f.read(path)).json().data;
 for(const source of ['https://user:password@example.invalid/tool','npm://ACCESS_TOKEN@registry.invalid/package','https://example.invalid/tool?token=TOKEN'])assert.equal((await f.write('PATCH',path,{entries:[{...entry,source}]},initial.etag)).statusCode,422);
 for(const version of ['latest',' latest','1.x','1.0 || 2.0','1.*'])assert.equal((await f.write('PATCH',path,{entries:[{...entry,version}]},initial.etag)).statusCode,422,version);
 assert.equal((await f.app.inject({method:'PATCH',url:'/api/v1'+path,headers:{host:f.headers.host,origin:f.headers.origin,authorization:'Bearer '+f.credential.token_secret,'idempotency-key':randomUUID(),'if-match':initial.etag},payload:{entries:[]}})).statusCode,403);
 assert.deepEqual((await f.read(path)).json().data.entries,[]);
});
test('sync authorization is checked separately from capability and unsupported sync preserves gaps without making a network request',async t=>{
 const {createServer}=await import('node:http');const server=createServer((_request,response)=>{hits++;response.end('unexpected');});let hits=0;await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve())));
 const address=server.address();assert.ok(address&&typeof address!=='string');const f=await setup(t),path=`/projects/${f.project.id}/tools`,initial=(await f.read(path)).json().data,manifest=(await f.write('PATCH',path,{entries:[{...entry,source:`http://127.0.0.1:${address.port}/tool`}]},initial.etag)).json().data,e=manifest.entries[0],input={session_id:f.session.id,manifest_revision:manifest.revision,entry_ids:[e.id],authorization:'existing_project_grant'};
 const unauthorized=(await f.write('POST',path+'/sync',input)).json().data;assert.equal(unauthorized.outcomes[0].download_state,'not_authorized');
 const grant=(await f.write('POST',path+'/sync-grants',{manifest_revision:manifest.revision,entry_ids:[e.id]})).json().data;const unsupported=(await f.write('POST',path+'/sync',input)).json().data;assert.equal(unsupported.outcomes[0].download_state,'failed');assert.equal(unsupported.outcomes[0].install_state,'not_needed');assert.equal(unsupported.outcomes[0].readiness,'unknown');assert.equal(hits,0);
 assert.equal((await f.write('POST','/tool-sync-grants/'+grant.id+'/revoke',{reason:'仅撤销同步授权'},grant.etag)).statusCode,200);assert.equal((await f.read(path+'/sync-grants')).json().data[0].revoked,true);assert.equal((await f.write('POST',path+'/sync',input)).json().data.outcomes[0].download_state,'not_authorized');

 const report=(await f.report([{entry_id:e.id,availability:'available',observed_version:e.version,observed_sha256:e.content_sha256,auth_state:'not_required'}],manifest.revision)).json().data;assert.equal(report.readiness.required_ready,true);
 const matching=(await f.write('POST',path+'/sync',input)).json().data;assert.equal(matching.outcomes[0].download_state,'not_needed');assert.equal(matching.outcomes[0].observation_source,'session_reported');assert.equal(hits,0);assert.equal((await f.read('/tool-syncs/'+matching.id)).json().data.id,matching.id);
});

test('project pins, report histories and applicability remain isolated; a manifest upgrade changes only its own context',async t=>{
 const f=await setup(t),path=`/projects/${f.project.id}/tools`,initial=(await f.read(path)).json().data,manifest=(await f.write('PATCH',path,{entries:[entry,{...entry,name:'Other adapter only',adapters:['link_only']}]},initial.etag)).json().data;
 const applicable=manifest.entries.find((item:{name:string})=>item.name===entry.name),observed={entry_id:applicable.id,availability:'available',observed_version:applicable.version,observed_sha256:applicable.content_sha256,auth_state:'not_required'},report=(await f.report([observed],manifest.revision)).json().data;
 assert.equal(report.readiness.required_ready,true);assert.equal(report.readiness.items.find((item:{applicable:boolean})=>!item.applicable).required,false);
 assert.throws(()=>f.store.db.prepare('UPDATE tool_manifest_revisions SET entries=? WHERE project_id=?').run('[]',f.project.id),/IMMUTABLE_MANIFEST/);assert.throws(()=>f.store.db.prepare('DELETE FROM tool_environment_reports WHERE id=?').run(report.id),/IMMUTABLE_REPORT/);
 const other=(await f.write('POST','/projects',{name:'Other tools',key:'OTHER',default_ticket_type:'general'})).json().data,otherPath=`/projects/${other.id}/tools`,otherInitial=(await f.read(otherPath)).json().data;
 const v2=(await f.write('PATCH',otherPath,{entries:[{...entry,version:'2.0.0',content_sha256:checksum('Skill version two')}]},otherInitial.etag)).json().data;assert.equal(v2.entries[0].version,'2.0.0');assert.equal((await f.read(path)).json().data.entries.find((item:{name:string})=>item.name===entry.name).version,'1.0.0');
 const instPath=`/projects/${f.project.id}/instruction`;let inst=(await f.read(instPath)).json().data;inst=(await f.write('PATCH',instPath,{body:'Rules'},inst.etag)).json().data;await f.write('POST',instPath+'/publish',{change_note:'v1'},inst.etag);
 const ticket=(await f.write('POST',`/projects/${f.project.id}/tickets`,{title:'Task',type:'general',definition:{description:'Work',scope:[],out_of_scope:[],acceptance:[],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})).json().data,contextPath=`/tickets/${ticket.id}/context`,first=(await f.read(contextPath)).json().data;
 const replacement=manifest.entries.map(({etag:_,...item}:{etag:string;id:string;name:string})=>item.name===entry.name?{...item,version:'1.1.0',content_sha256:checksum('Updated')}:item);await f.write('PATCH',path,{entries:replacement},manifest.etag);
 assert.notEqual((await f.read(contextPath)).json().data.snapshot_sha256,first.snapshot_sha256);const check=(await f.write('POST',path+'/readiness',{session_id:f.session.id,manifest_revision:2})).json().data;assert.equal(check.required_ready,false);assert.equal(check.source,'unobserved');
 const history=(await f.read(`/sessions/${f.session.id}/tool-reports`)).json().data;assert.equal(history[0].readiness.required_ready,true);assert.equal(history[0].manifest_revision,1);
});
