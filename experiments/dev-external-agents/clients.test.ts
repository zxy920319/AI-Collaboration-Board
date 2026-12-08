import {agentActor} from '../../apps/api/src/local/agents.ts';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {commandFixture} from '../../apps/cli/test/command-fixture.ts';
import {useProfile} from '../../apps/cli/src/profile.ts';
// @ts-ignore Integration installer is an ESM script.
import {installSkill} from '../../integrations/install-skill.mjs';

const client=process.env.ACB_REAL_CLIENT;
test('real client reads its independent platform identity and selected ticket', {skip:!client},async t=>{
  const paired=process.env.ACB_CLIENT_MODE==='pair';
  const lifecycle=paired||process.env.ACB_CLIENT_MODE==='lifecycle';
  let auditFile:string|undefined;
  let marker:string|undefined,primarySecret:string|undefined,peerSecret:string|undefined;
  const timeline:{method:string;path:string;status:number;session_id:string|null;client_call:boolean;after_revoke:boolean;credential_owner:string|null}[]=[];
  let clientRunning=false;
  let publishedAfterBlock=false,revokedAfterComplete=false;
  const f=await commandFixture(t,app=>{
    app.addHook('onResponse',async(request,reply)=>{
      timeline.push({method:request.method,path:request.url,status:reply.statusCode,session_id:agentActor(request)?.sessionId??null,client_call:clientRunning,after_revoke:revokedAfterComplete,credential_owner:primarySecret&&request.headers.authorization==='Bearer '+primarySecret?'primary':peerSecret&&request.headers.authorization==='Bearer '+peerSecret?'peer':null});
      if(auditFile)writeFileSync(auditFile,JSON.stringify(timeline,null,2));
      if(lifecycle&&!publishedAfterBlock&&request.method==='POST'&&request.url.endsWith('/block')&&reply.statusCode===200) {
        publishedAfterBlock=true;
        let draft=(await f.read(f.instruction)).json().data;
        draft=(await f.write('PATCH',f.instruction,{body:'Owner decision: fixture resources are now available. Read this revision and explicitly acknowledge before resuming.'},draft.etag)).json().data;
        await f.write('POST',f.instruction+'/publish',{change_note:'Owner fixture decision after blockage'},draft.etag);
      }
      if(lifecycle&&!revokedAfterComplete&&request.method==='POST'&&request.url.endsWith('/complete')&&reply.statusCode===200) {
        revokedAfterComplete=true;
        await f.write('POST','/session-credentials/'+f.credential.id+'/revoke',{reason:'Independent fixture revocation after completion'},f.credential.etag);
        if(marker)writeFileSync(marker,'revoked');
      }
    });
  });
  auditFile=join(f.root,client+'-live-audit.json');
  primarySecret=f.credential.token_secret;
  const spec=(await f.write('POST','/projects/'+f.project.id+'/specs',{title:'External participant acceptance',body:readFileSync(resolve('docs/superpowers/specs/2026-12-08-external-agent-integrations.md'),'utf8')})).json().data;
  await f.write('POST','/specs/'+spec.id+'/publish',{change_note:'Isolated real-client acceptance fixture'},spec.etag);
  await f.write('PATCH','/tickets/'+f.ticket.id,{definition:{...f.definition,spec_ids:[spec.id]}},f.ticket.etag);
  const workspace=join(f.root,'workspace');mkdirSync(workspace);
  const target=client==='agy'?'antigravity':client!;
  const profile=target;
  await useProfile(f.options,profile,f.credential.token_secret);
  const skill=installSkill(target,workspace);
  let prompt=`Read the skill file ${skill}. The user selected ticket ${f.ticket.id}. Follow that skill using profile ${profile}. This is a read-only acceptance: run the actual CLI status and context commands, read the current Instructions and Spec from context, and do not claim, start, or modify any ticket or file. Reply with project_id, session_id, ticket_id and instruction revision observed from the actual command output. Do not print credentials. If a command fails, stop and return only its error. Do not diagnose internals or inspect other files.`;
  if(lifecycle)prompt=`Read skill ${skill}. The user explicitly authorizes this isolated general test ticket ${f.ticket.id}, profile ${profile}. Use only its platform CLI and workspace JSON input files. Do not modify product source or run git. Execute status, context (read all requirements), claim, context again, start a logical workspace with host fixture, workspace logical and checks_summary explaining this test, progress, then block with reason 'Need owner decision', unblock_condition 'Owner publishes decision', next_step 'Read new requirements'. The test owner automatically publishes Instructions v2 after block. For negative acceptance deliberately attempt resume once using the stale cached ticket before rereading, expect 412 and continue. Then context, read the new owner decision and explicitly instruction-ack its actual revision/hash, execution ack with the logical workspace report, resume, progress and complete. Complete the original required AC with actual CLI evidence, body, artifact_refs [], tests [], unverified [] and handoff_summary. After successful complete the test owner automatically revokes this profile's credential; run status once and verify 401. Stop any old execution writes. Report observed project_id, session_id, ticket_id, execution_id, final state and revocation result. Credentials remain inside the CLI secure profile. Unexpected errors must be reported without inventing success. This entire fixture sequence is authorized; the deliberate stale resume and final revoked status are expected errors.`;
  const env={...process.env,ACB_CLI:resolve('apps/cli/dist/main.js'),ACB_DATA_DIR:f.root,ACB_AGENT_DIR:f.options.directory};
  let peerRun:Promise<unknown>|undefined,peer:any;
  const peerTimeline=timeline;
  const peerAbort=new AbortController();
  t.after(async()=>{peerAbort.abort();await peerRun?.catch(()=>{});});
  if(paired) {
    const peerAgent=(await f.write('POST','/agents',{name:'Independent DSH participant'})).json().data;
    const peerSession=(await f.write('POST','/projects/'+f.project.id+'/sessions',{agent_id:peerAgent.id,provider:'external',binding_mode:'managed',directory_grant_id:null})).json().data;
    const peerParent=(await f.write('POST','/agents/'+peerAgent.id+'/tokens',{project_grants:[{project_id:f.project.id,scopes:['read']}]})).json().data;
    const peerCredential=(await f.write('POST','/sessions/'+peerSession.id+'/credentials',{token_id:peerParent.id})).json().data;
    const peerCreated=(await f.write('POST','/projects/'+f.project.id+'/tickets',{title:'Independent read-only DSH work',type:'general',definition:f.definition,completion_gate:'work_completed',priority:'P2'})).json().data;
    const peerTicket=(await f.write('POST','/tickets/'+peerCreated.id+'/transition',{action:'prepare'},peerCreated.etag)).json().data;
    peerSecret=peerCredential.token_secret;
    peer={...f,session:peerSession,credential:peerCredential,ticket:peerTicket};
    const peerWorkspace=join(peer.root,'peer-workspace');mkdirSync(peerWorkspace);
    await useProfile(peer.options,'dsh',peer.credential.token_secret);
    const peerSkill=installSkill('dsh',peerWorkspace);
    marker=join(f.root,'paired-revoked.txt');
    const peerPrompt=`Read ${peerSkill}. Read-only isolated acceptance, profile dsh, selected ticket ${peer.ticket.id}. Run actual CLI status and context now. Then use PowerShell to wait until Test-Path '${marker}' is true (poll every 2 seconds, maximum 1200 seconds). This marker is written by the authorized owner when the OTHER client's separate credential is revoked. After the marker appears run your own CLI status and context again, both must still succeed. Do not claim or modify tickets. Never print secrets. Report actual identity and both reads. The wait and read sequence is fully authorized.`;
    const peerRoot=join(process.env.LOCALAPPDATA!,'Programs','DeepSeek Harness');
    clientRunning=true;
    peerRun=promisify(execFile)(join(peerRoot,'DeepSeek Harness.exe'),['--expose-internals',join(peerRoot,'resources','app.asar','dsh','node_modules','@deepseek-ai','dsh-desktop-host','lib','cli.js'),'headless','--permission-mode','danger-full-access','--approval-policy','never','--add-dir',f.root,'--add-dir',peer.root,peerPrompt],{cwd:peerWorkspace,env:{...process.env,ELECTRON_RUN_AS_NODE:'1',ACB_CLI:resolve('apps/cli/dist/main.js'),ACB_DATA_DIR:peer.root,ACB_AGENT_DIR:peer.options.directory},signal:peerAbort.signal,timeout:1260000,maxBuffer:2*1024*1024,windowsHide:true});
    // Observe rejection immediately even while the other client runs.
    let peerEnded=false;
    peerRun.then(()=>{peerEnded=true;},()=>{peerEnded=true;});
    const readyBy=Date.now()+180000;
    while(!timeline.some(e=>e.session_id===peer.session.id&&e.path.endsWith('/tickets/'+peer.ticket.id+'/context')&&e.status===200)) {
      if(peerEnded){peerAbort.abort();await peerRun.catch(()=>{});throw Error('DSH_ENDED_BEFORE_FIRST_CONTEXT');}
      if(Date.now()>readyBy){peerAbort.abort();await peerRun.catch(()=>{});throw Error('DSH_FIRST_READ_TIMEOUT');}
      await new Promise(resolve=>setTimeout(resolve,200));
    }
  }
  let binary:string,args:string[];
  if(client==='dsh') {
    const root=join(process.env.LOCALAPPDATA!,'Programs','DeepSeek Harness');
    binary=join(root,'DeepSeek Harness.exe');
    args=['--expose-internals',join(root,'resources','app.asar','dsh','node_modules','@deepseek-ai','dsh-desktop-host','lib','cli.js'),'headless','--permission-mode',process.env.ACB_DSH_PERMISSION==='danger-full-access'?'danger-full-access':'workspace-write','--approval-policy','never','--add-dir',f.root,prompt];
    env.ELECTRON_RUN_AS_NODE='1';
  } else {
    binary=join(process.env.LOCALAPPDATA!,'agy','bin','agy.exe');
    const cli=resolve('apps/cli/dist/main.js');
    const escape=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const rule='command(regex:^node "'+escape(cli)+'" --profile antigravity (status|context|claim|start|progress|block|ack|resume|complete|instruction-ack|retry)( [a-zA-Z0-9_ .:/\\\\"-]+)?$)';
    const settingsFile=join(process.env.USERPROFILE!,'.gemini','antigravity-cli','settings.json');
    const configured=existsSync(settingsFile)?JSON.parse(readFileSync(settingsFile,'utf8')).permissions??{}:{};
    const settings={permissions:{...configured,allow:[...(configured.allow??[]),rule]}};
    prompt+=` For this isolated headless run, every shell command must use the exact literal prefix node "${cli}" --profile antigravity, one command per call. Do not use environment variables, PowerShell call operator, pipelines, statement chains, scripts, or shell JSON construction. Use the workspace file-writing tool to create JSON files. Use simple English argument values. This session allows only this CLI command pattern; unexpected permission denial is a failed acceptance, never success.`;
    args=['--print',prompt,'--output-format','json','--print-timeout','1140s','--effort','low','--settings',JSON.stringify(settings)];
  }
  let result;
  clientRunning=true;
  try {result=await promisify(execFile)(binary,args,{cwd:workspace,env,timeout:1200000,maxBuffer:2*1024*1024,windowsHide:true});}
  catch(error) {
    const failure=error as Error&{stdout?:string;stderr?:string};
    const safe=((failure.stdout??'')+'\n'+(failure.stderr??'')).replace(/ac[bs]_[a-f0-9]{64}/gi,'[REDACTED]');
    const evidence=f.root;
    writeFileSync(join(evidence,client+'-failure.txt'),safe);
    if(marker&&existsSync(f.root))writeFileSync(marker,'aborted');
    peerAbort.abort();await peerRun?.catch(()=>{});
    throw Error('REAL_CLIENT_FAILED '+safe.slice(-1200));
  }
  writeFileSync(join(f.root,client+'-last-output.txt'),(result.stdout+'\nSTDERR:\n'+result.stderr).replace(/ac[bs]_[a-f0-9]{64}/gi,'[REDACTED]'));
  if(marker&&!revokedAfterComplete)writeFileSync(marker,'aborted: client ended before completion; assertions must reject this run');
  const peerResult=peerRun?await peerRun as {stdout:string}:undefined;
  if(paired) {
    for(const after of [false,true])for(const path of ['/local/agent/whoami','/tickets/'+peer.ticket.id+'/context'])
      assert.ok(peerTimeline.some(e=>e.after_revoke===after&&e.session_id===peer.session.id&&e.status===200&&e.path.endsWith(path)),'DSH independent read before/after revocation '+path);
    assert.equal((await peer.read('/tickets/'+peer.ticket.id)).json().data.state,'todo');
    assert.notEqual(peer.session.id,f.session.id);
    assert.ok(peerTimeline.filter(e=>e.client_call&&e.session_id===peer.session.id).every(e=>e.method==='GET'));
    const peerFinal=(await peer.read('/tickets/'+peer.ticket.id)).json().data;
    assert.equal(peerFinal.session_id,peer.ticket.session_id);
    assert.equal(peerFinal.assignment_epoch,peer.ticket.assignment_epoch);
  }
  const output=result.stdout;
  assert.ok(!output.includes(f.credential.token_secret));
  if(peerResult)assert.ok(!peerResult.stdout.includes(peer.credential.token_secret));
  const calls=timeline.filter(event=>event.client_call&&event.session_id===f.session.id);
  assert.ok(calls.some(event=>event.path.endsWith('/local/agent/whoami')&&event.status===200),'Real client must read its authenticated identity');
  assert.ok(calls.some(event=>event.path.endsWith('/tickets/'+f.ticket.id+'/context')&&event.status===200),'Real client must read the selected context');
  if(!lifecycle)assert.ok(calls.every(event=>event.method==='GET'),'Read-only client must not write');
  const final=(await f.read('/tickets/'+f.ticket.id)).json().data;
  assert.equal(final.state,lifecycle?'done':'todo');
  if(lifecycle) {
    assert.equal(final.session_id,f.session.id);
    const startCall=calls.find(e=>e.path.endsWith('/tickets/'+f.ticket.id+'/start')&&e.status===201);assert.ok(startCall);
    const completedExecution=(await f.read('/tickets/'+f.ticket.id+'/executions')).json().data[0];
    const executionPath='/executions/'+completedExecution.id;
    const sequence=[['/local/agent/whoami',200],['/tickets/'+f.ticket.id+'/context',200],['/tickets/'+f.ticket.id+'/claim',201],['/tickets/'+f.ticket.id+'/context',200],['/tickets/'+f.ticket.id+'/start',201],[executionPath+'/progress',201],[executionPath+'/block',200],[executionPath+'/resume',412],['/tickets/'+f.ticket.id+'/context',200],['/projects/'+f.project.id+'/instruction/acks',201],[executionPath+'/ack',200],[executionPath+'/resume',200],[executionPath+'/progress',201],[executionPath+'/complete',200]] as const;
    let cursor=0;
    for(const [path,status] of sequence) {
      const found=calls.findIndex((e,i)=>i>=cursor&&e.path.endsWith(path)&&e.status===status);
      assert.ok(found>=0,'Required authenticated lifecycle step '+path+' '+status);cursor=found+1;
    }
    assert.ok(timeline.some(e=>e.path.endsWith('/local/agent/whoami')&&e.status===401&&e.after_revoke&&e.credential_owner==='primary'),'Expected revoked status');
    assert.ok(publishedAfterBlock&&revokedAfterComplete);
  }
  const evidence=resolve('experiments/dev-external-agents');mkdirSync(evidence,{recursive:true});
  const safe='Client output omitted by repository log policy';
  writeFileSync(join(evidence,client+(paired?'-pair-lifecycle.json':lifecycle?'-lifecycle.json':'-read.json')),JSON.stringify({peer:peerResult?{read_before_and_after_revocation:true}:null,client,observed_at:new Date().toISOString(),credential_scan:!output.includes(f.credential.token_secret),model_summary_matches_identity:output.includes(f.session.id),mode:lifecycle?'real-client-lifecycle':'real-client-read-only',final_state:final.state,dsh_permission:client==='dsh'?(process.env.ACB_DSH_PERMISSION??'workspace-write'):null},null,2)+'\n');
});
