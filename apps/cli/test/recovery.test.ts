import assert from 'node:assert/strict';
import {test} from 'node:test';
import {commandFixture} from './command-fixture.ts';
import {request} from '../src/protocol.ts';
import type {ProfileAccess} from '../src/profile.ts';
import {useProfile} from '../src/profile.ts';
import {loadState,saveState} from '../src/commands.ts';
import {createHash} from 'node:crypto';

test('public CLI explicitly acknowledges changed requirements and resumes a blocked execution', {skip:process.platform!=='win32'},async t=>{
  const f=await commandFixture(t),id=f.ticket.id;
  await f.cmd('context',id);await f.cmd('claim',id);await f.cmd('context',id);
  const started=await f.cmd('start',id,'--host','fixture','--workspace','logical','--checks','Explicit check'),execution=started.execution.id;
  await f.cmd('block',execution,'--from-file',f.file({reason:'Need decision',unblock_condition:'Owner publishes decision',next_step:'Read updated requirements'}));
  let instruction=(await f.read(f.instruction)).json().data;
  instruction=(await f.write('PATCH',f.instruction,{body:'New exact requirements'},instruction.etag)).json().data;
  await f.write('POST',f.instruction+'/publish',{change_note:'New decision'},instruction.etag);
  await assert.rejects(f.cmd('resume',execution));
  const context=await f.cmd('context',id),published=context.content.instruction;
  await f.cmd('instruction-ack',f.project.id,'--revision',String(published.revision),'--sha256',published.sha256);
  await f.cmd('ack',execution,'--from-file',f.file({host_label:'fixture',workspace_label:'logical',workspace_mode:'logical',checks_summary:'Read and explicitly confirmed new requirements'}));
  const resumed=await f.cmd('resume',execution);
  assert.equal(resumed.ticket.state,'in_progress');
  const ended=await f.write('POST','/executions/'+execution+'/stop',{reason:'Owner changed assignment',clear_assignee:true},resumed.ticket.etag);
  assert.equal(ended.statusCode,200,ended.body);
  await assert.rejects(f.cmd('progress',execution,'--from-file',f.file({summary:'Old execution must not write'})));
});

test('lost committed response survives process restart and retry reuses original operation exactly once', {skip:process.platform!=='win32'},async t=>{
  let loseNext=false;
  const f=await commandFixture(t,app=>{
    app.addHook('onSend',async(request,reply,payload)=>{
      if(loseNext&&request.method==='POST'&&request.url.endsWith('/progress')) {loseNext=false;reply.raw.destroy();}
      return payload;
    });
  });
  const id=f.ticket.id;
  await f.cmd('context',id);await f.cmd('claim',id);await f.cmd('context',id);
  const started=await f.cmd('start',id,'--host','fixture','--workspace','logical','--checks','Explicit check'),execution=started.execution.id;
  loseNext=true;
  await assert.rejects(f.cmd('progress',execution,'--from-file',f.file({summary:'Committed once'})));
  assert.equal((await f.read('/executions/'+execution+'/progress')).json().data.length,1);
  await assert.rejects(f.cmd('progress',execution,'--from-file',f.file({summary:'Conflicting write'})));
  const replay=await f.cmd('retry');
  assert.equal(replay.summary,'Committed once');
  assert.equal((await f.read('/executions/'+execution+'/progress')).json().data.length,1);
});

test('transport honors Retry-After with the same idempotency key and body',async()=>{
  const calls:RequestInit[]=[],delays:number[]=[];
  const mockFetch=(async(_url:unknown,init:RequestInit)=>{
    calls.push(init);
    return calls.length===1?new Response(JSON.stringify({error:{code:'RATE_LIMITED'}}),{status:429,headers:{'retry-after':'60'}}):new Response(JSON.stringify({data:{id:'one-operation'}}));
  }) as typeof fetch;
  const result=await request({credential:'fixture',origin:new URL('http://127.0.0.1:1234')} as ProfileAccess,'POST','/executions/fixture/progress',{summary:'Once'},undefined,'original-key',{fetch:mockFetch,sleep:async delay=>{delays.push(delay);}});
  assert.equal(result.id,'one-operation');
  assert.deepEqual(delays,[60000]);
  assert.deepEqual(calls.map(c=>(c.headers as Record<string,string>)['idempotency-key']),['original-key','original-key']);
  assert.equal(calls[0]!.body,calls[1]!.body);
  assert.equal((calls[0]!.headers as Record<string,string>)['if-match'],undefined);
});

test('same-session credential replacement preserves legacy pending keys and execution mapping',{skip:process.platform!=='win32'},async t=>{
  let loseNext=false;
  const f=await commandFixture(t,app=>{
    app.addHook('onSend',async(request,reply,payload)=>{
      if(loseNext&&request.method==='POST'&&request.url.endsWith('/progress')) {loseNext=false;reply.raw.destroy();}
      return payload;
    });
  });
  await f.cmd('context',f.ticket.id);await f.cmd('claim',f.ticket.id);await f.cmd('context',f.ticket.id);
  const started=await f.cmd('start',f.ticket.id,'--host','fixture','--workspace','logical','--checks','Explicit check');
  loseNext=true;
  await assert.rejects(f.cmd('progress',started.execution.id,'--from-file',f.file({summary:'Committed before rotation'})));
  await useProfile(f.options,'fixture',undefined,async access=>{
    const state=loadState(access);state.principal=createHash('sha256').update(f.credential.token_secret).digest('hex');saveState(access,state);
  });
  const replacement=(await f.write('POST','/sessions/'+f.session.id+'/credentials',{token_id:f.parent.id})).json().data;
  await f.write('POST','/session-credentials/'+f.credential.id+'/revoke',{reason:'Rotation'},f.credential.etag);
  await useProfile(f.options,'fixture',replacement.token_secret);
  assert.equal((await f.cmd('retry')).summary,'Committed before rotation');
  await f.cmd('progress',started.execution.id,'--from-file',f.file({summary:'Continued after rotation'}));
  assert.equal((await f.read('/executions/'+started.execution.id+'/progress')).json().data.length,2);
});
