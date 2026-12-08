import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {FastifyInstance} from 'fastify';
import type {TestContext} from 'node:test';
import {localFixture} from '../../api/test/local-fixture.ts';
import {publishBridge} from '../../api/src/local/bridge-file.ts';
import {useProfile} from '../src/profile.ts';

export async function commandFixture(t:TestContext,configure?:(app:FastifyInstance)=>void) {
  const root=mkdtempSync(join(process.env.ACB_TEST_TEMP??tmpdir(),'acb-command-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const f=await localFixture(t,Date.now,configure);
  const project=(await f.write('POST','/projects',{name:'Commands',key:'COMMANDS',default_ticket_type:'general'})).json().data;
  const instruction='/projects/'+project.id+'/instruction';
  const draft=(await f.write('PATCH',instruction,{body:'Fixture requirements'},(await f.read(instruction)).json().data.etag)).json().data;
  await f.write('POST',instruction+'/publish',{change_note:'Fixture'},draft.etag);
  const agent=(await f.write('POST','/agents',{name:'Fixture participant'})).json().data;
  const session=(await f.write('POST',`/projects/${project.id}/sessions`,{agent_id:agent.id,provider:'external',binding_mode:'managed',directory_grant_id:null})).json().data;
  const parent=(await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:project.id,scopes:['plan:write','read','claim','execution:start','execution:report','execution:complete']}]})).json().data;
  const credential=(await f.write('POST',`/sessions/${session.id}/credentials`,{token_id:parent.id})).json().data;
  const definition={description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]};
  const created=(await f.write('POST',`/projects/${project.id}/tickets`,{title:'Fixture work',type:'general',definition,completion_gate:'work_completed',priority:'P2'})).json().data;
  const ticket=(await f.write('POST',`/tickets/${created.id}/transition`,{action:'prepare'},created.etag)).json().data;
  const origin=await f.app.listen({host:'127.0.0.1',port:0});
  const remove=publishBridge(root,origin);t.after(remove);
  const options={directory:join(root,'witchup','agent'),dataDirectory:root};
  await useProfile(options,'fixture',credential.token_secret);
  let sequence=0;
  function file(value:unknown) {const path=join(root,`input-${sequence++}.json`);writeFileSync(path,JSON.stringify(value));return path;}
  async function cmd(...args:string[]) {
    const result=await promisify(execFile)(process.env.ACB_TEST_NODE??process.execPath,[process.env.ACB_TEST_CLI_ENTRY??'src/main.ts','--profile','fixture',...args],{cwd:new URL('..',import.meta.url),env:{...process.env,LOCALAPPDATA:root,WITCHUP_DATA_DIR:root,WITCHUP_AGENT_DIR:options.directory}});
    assert.ok(!result.stdout.includes(credential.token_secret));
    return JSON.parse(result.stdout);
  }
  return {...f,root,options,project,instruction,agent,session,parent,credential,ticket,definition,origin,file,cmd};
}
