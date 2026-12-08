import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {localFixture} from '../../api/test/local-fixture.ts';
import {publishBridge} from '../../api/src/local/bridge-file.ts';
import {useProfile} from '../src/profile.ts';
import {loadState,saveState} from '../src/commands.ts';

test('one encrypted AI login supports new sessions, process restarts and isolated pending state',{skip:process.platform!=='win32'},async t=>{
  const root=mkdtempSync(join(tmpdir(),'witchup-auto-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const f=await localFixture(t);
  const project=(await f.write('POST','/projects',{name:'Auto CLI',key:'AUTOCLI',default_ticket_type:'general'})).json().data;
  const agent=(await f.write('POST','/agents',{name:'Local AI'})).json().data;
  const parent=(await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:project.id,scopes:['read']}]})).json().data;
  const origin=await f.app.listen({host:'127.0.0.1',port:0});t.after(publishBridge(root,origin));
  const directory=join(root,'AI-Collaboration-Board','agent'),options={directory,dataDirectory:root,sessionKey:'chat-a'};
  const a=await useProfile(options,'local-ai',parent.token_secret);
  await useProfile(options,'local-ai',undefined,async access=>{
    const state=loadState(access);state.tickets['saved-ticket']={etag:'a',epoch:1,snapshot:'a'};saveState(access,state);
  });
  const b=await useProfile({...options,sessionKey:'chat-b'},'local-ai');assert.notEqual(a.session.id,b.session.id);
  const concurrent=await Promise.all(['chat-a','chat-b'].map(sessionKey=>useProfile({...options,sessionKey},'local-ai')));
  assert.deepEqual(concurrent.map(identity=>identity.session.id),[a.session.id,b.session.id]);
  await useProfile({...options,sessionKey:'chat-b'},'local-ai',undefined,async access=>assert.deepEqual(loadState(access).tickets,{}));
  await useProfile(options,'local-ai',undefined,async access=>assert.equal(loadState(access).tickets['saved-ticket']?.etag,'a'));
  assert.ok(!readFileSync(join(directory,'local-ai','credential.dpapi')).includes(parent.token_secret));
  const run=async(sessionKey:string)=>JSON.parse((await promisify(execFile)(process.execPath,['src/main.ts','--profile','local-ai','status'],{cwd:new URL('..',import.meta.url),env:{...process.env,LOCALAPPDATA:root,ACB_DATA_DIR:root,WITCHUP_SESSION_ID:sessionKey}})).stdout);
  assert.equal((await run('chat-a')).session.id,a.session.id);
  assert.equal((await run('chat-b')).session.id,b.session.id);
  const defaults={directory,dataDirectory:root};
  const fallback=await useProfile(defaults,'local-ai');assert.equal((await useProfile(defaults,'local-ai')).session.id,fallback.session.id);
  // Failed reconfiguration must preserve the working saved AI authorization.
  await assert.rejects(useProfile(options,'local-ai','acb_'+'0'.repeat(64)),/UNAUTHENTICATED/);
  assert.equal((await useProfile(options,'local-ai')).session.id,a.session.id);
  await f.write('POST',`/tokens/${parent.id}/revoke`,{reason:'Withdraw'},parent.etag);
  await assert.rejects(useProfile({...options,sessionKey:'chat-c'},'local-ai'),/TOKEN_REVOKED/);
});
