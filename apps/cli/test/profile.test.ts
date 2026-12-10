import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createServer} from 'node:http';
import {identityAt} from '../src/bridge.ts';
import {readCredential} from '../src/main.ts';
import {PassThrough} from 'node:stream';
import {useProfile,protect,readGlobalProfile} from '../src/profile.ts';
import {resolveBridge} from '../src/bridge.ts';
import {publishBridge} from '../../api/src/local/bridge-file.ts';
import {localFixture} from '../../api/test/local-fixture.ts';

test('real API and Windows CLI preserve two encrypted identities, failed relogin and revocation', {skip:process.platform!=='win32'}, async t => {
  const directory=mkdtempSync(join(tmpdir(),'acb-cli-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const f=await localFixture(t);
  const project=(await f.write('POST','/projects',{name:'CLI',key:'CLI',default_ticket_type:'general'})).json().data;
  const agent=(await f.write('POST','/agents',{name:'Test agent'})).json().data;
  const parent=(await f.write('POST',`/agents/${agent.id}/tokens`,{project_grants:[{project_id:project.id,scopes:['read']}]})).json().data;
  async function issue() {
    const session=(await f.write('POST',`/projects/${project.id}/sessions`,{agent_id:agent.id,provider:'external',binding_mode:'managed',directory_grant_id:null})).json().data;
    return (await f.write('POST',`/sessions/${session.id}/credentials`,{token_id:parent.id})).json().data;
  }
  const first=await issue(),second=await issue();
  // The fixture uses a fixed Host check. Its TCP listener is for public CLI requests.
  const address=await f.app.listen({host:'127.0.0.1',port:0});
  // buildLocalApp checks the actual socket port, so a real listener needs no override.
  const remove=publishBridge(directory,address);t.after(remove);
  const options={directory:join(directory,'AI-Collaboration-Board','agent'),dataDirectory:directory};
  const a=await useProfile(options,'first',first.token_secret);
  const b=await useProfile(options,'second',second.token_secret);
  assert.notEqual(a.session.id,b.session.id);
  const command=await promisify(execFile)(process.execPath,['src/main.ts','--profile','first','status'],{cwd:new URL('..',import.meta.url),env:{...process.env,LOCALAPPDATA:directory,ACB_DATA_DIR:directory}});
  assert.equal(JSON.parse(command.stdout).session.id,a.session.id);
  const cipher=readFileSync(join(options.directory,'first','credential.dpapi'));
  assert.ok(!cipher.includes(first.token_secret));
  await assert.rejects(useProfile(options,'first','acs_'+'0'.repeat(64)),/TOKEN_REVOKED/);
  assert.equal((await useProfile(options,'first')).session.id,a.session.id);
  assert.deepEqual(readFileSync(join(options.directory,'first','credential.dpapi')),cipher);
  for(const name of ['../escape','CON','nul','com1'])await assert.rejects(useProfile(options,name),/INVALID_PROFILE/);
  await f.write('POST',`/session-credentials/${first.id}/revoke`,{reason:'Test'},first.etag);
  await assert.rejects(useProfile(options,'first'),/TOKEN_REVOKED/);
  assert.equal((await useProfile(options,'second')).session.id,b.session.id);
  // Tampered discovery must fail before any authenticated request.
  const bridgeFile=join(directory,'bridge.json');const original=readFileSync(bridgeFile,'utf8');
  writeFileSync(bridgeFile,JSON.stringify({...JSON.parse(original),pid:2147483647}));
  assert.throws(()=>resolveBridge(directory),/BRIDGE_NOT_RUNNING/);
  writeFileSync(bridgeFile,original);
});

test('CLI refuses credential arguments and noninteractive secret input',()=>{
  for(const args of [['--profile','test','login','acs_'+'1'.repeat(64)],['--profile','test','login']]) {
    const result=spawnSync(process.execPath,['src/main.ts',...args],{cwd:new URL('..',import.meta.url),encoding:'utf8',input:'hidden-test-value'});
    assert.equal(result.status,1);
    assert.ok(!result.stdout.includes('hidden-test-value'));
    assert.ok(!result.stdout.includes('acs_'));
  }
});

test('interactive credential input hides content and restores terminal after enter or cancellation',async()=>{
  for(const cancelled of [false,true]) {
    const raw:boolean[]=[];
    const input=Object.assign(new PassThrough(),{isTTY:true,setRawMode:(value:boolean)=>{raw.push(value);}});
    const output=Object.assign(new PassThrough(),{isTTY:true});
    let visible='';output.on('data',chunk=>{visible+=chunk.toString();});
    const pending=readCredential(input as unknown as NodeJS.ReadStream,output as unknown as NodeJS.WriteStream);
    const secret='acs_'+'1'.repeat(64);
    input.write(secret+(cancelled?'\u0003':'\r'));
    if(cancelled)await assert.rejects(pending,/LOGIN_CANCELLED/);
    else assert.equal(await pending,secret);
    assert.deepEqual(raw,[true,false]);
    assert.ok(!visible.includes(secret));
  }
});

test('DPAPI round trip', {skip:process.platform!=='win32'},()=>{
  const input=Buffer.from('fixture secret');
  const ciphertext=protect(input,false);
  assert.notDeepEqual(ciphertext,input);
  assert.deepEqual(protect(ciphertext,true),input);
});

test('empty or legacy PID lock files cannot strand a profile without a live OS lease',{skip:process.platform!=='win32'},async t=>{
  const directory=mkdtempSync(join(tmpdir(),'acb-abandoned-lock-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const identity={contract_version:'0.14',agent:{id:'agent',name:'A'},project:{id:'project',key:'P',name:'P'},session:{id:'session',binding_mode:'unbound',capabilities:{}},scopes:['read'],credential:{expires_at:'2099-01-01T00:00:00Z'}};
  const options={directory,dataDirectory:directory,resolveBridge:()=>new URL('http://127.0.0.1:1234'),identityAt:async()=>identity,protect:(b:Buffer)=>b};
  await useProfile(options,'test','acs_'+'1'.repeat(64));
  for(const stale of ['',String(process.pid)]) {
    writeFileSync(join(directory,'test','profile.lock'),stale);
    assert.equal((await useProfile(options,'test')).session.id,'session');
  }
});

test('concurrent commands cannot replace a profile while login is validating',{skip:process.platform!=='win32'},async t=>{
  const directory=mkdtempSync(join(tmpdir(),'acb-profile-lock-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  let release!:(value:any)=>void;
  let entered!:()=>void;const ready=new Promise<void>(resolve=>{entered=resolve;});
  const waiting=new Promise<any>(resolve=>{release=resolve;});
  const options={directory,dataDirectory:directory,resolveBridge:()=>new URL('http://127.0.0.1:1234'),identityAt:()=>{entered();return waiting;},protect:(b:Buffer)=>b};
  const pending=useProfile(options,'test','acs_'+'1'.repeat(64));
  await ready;
  await assert.rejects(useProfile(options,'test','acs_'+'2'.repeat(64)),/PROFILE_BUSY/);
  release({contract_version:'0.14',agent:{id:'agent'},project:{id:'project'},session:{id:'session'},scopes:['read'],credential:{expires_at:'2099-01-01T00:00:00Z'}});
  await pending;
  assert.equal((await useProfile(options,'test')).session.id,'session');
});


test('identity redirects never transmit a credential to the redirect destination',async t=>{
  let destinationHits=0;
  const destination=createServer((_req,res)=>{destinationHits++;res.end('{}');});
  await new Promise<void>(resolve=>destination.listen(0,'127.0.0.1',resolve));
  const address=destination.address() as {port:number};
  const source=createServer((_req,res)=>{res.writeHead(302,{Location:`http://127.0.0.1:${address.port}/capture`});res.end();});
  await new Promise<void>(resolve=>source.listen(0,'127.0.0.1',resolve));
  t.after(()=>{source.close();destination.close();});
  await assert.rejects(identityAt(new URL(`http://127.0.0.1:${(source.address() as {port:number}).port}`),'acs_'+'1'.repeat(64)),/BRIDGE_NOT_RUNNING/);
  assert.equal(destinationHits,0);
});

test('identity preflight honors 429 Retry-After',async()=>{
 let calls=0;const delays:number[]=[];
 const result=await identityAt(new URL('http://127.0.0.1:1234'),'test',{fetch:(async()=>{
 calls++;return calls===1?new Response('{}',{status:429,headers:{'retry-after':'2'}}):new Response(JSON.stringify({data:{contract_version:'0.14',agent:{id:'a'},project:{id:'p'},session:{id:'s'},scopes:['read'],credential:{expires_at:'2099-01-01'}}}));
 }) as typeof fetch,sleep:async ms=>{delays.push(ms);}});
 assert.equal(result.session.id,'s');assert.equal(calls,2);assert.deepEqual(delays,[2000]);
});


test('CLI identifies an unusable profile location without exposing filesystem paths',t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-storage-error-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const blocked=join(root,'not-a-directory');writeFileSync(blocked,'existing file');
 const result=spawnSync(process.execPath,['src/main.ts','--profile','test','status'],{cwd:new URL('..',import.meta.url),encoding:'utf8',env:{...process.env,WITCHUP_AGENT_DIR:blocked}});
 assert.equal(result.status,1);
 assert.equal(JSON.parse(result.stdout).code,'PROFILE_STORAGE_UNAVAILABLE');
 assert.ok(!result.stdout.includes(root));assert.ok(!result.stderr.includes(root));
});

test('global project listing follows cursors beyond the first hundred projects',async t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-project-pages-'));t.after(()=>rmSync(root,{recursive:true,force:true}));mkdirSync(join(root,'codex'));writeFileSync(join(root,'codex','credential.dpapi'),JSON.stringify({credential:'acb_'+'a'.repeat(64)}));const seen=[];
 const server=createServer((req,res)=>{seen.push(req.url);const second=new URL(req.url,'http://localhost').searchParams.has('cursor');res.setHeader('content-type','application/json');res.end(JSON.stringify({data:second?[{id:'future-project'}]:Array.from({length:100},(_,id)=>({id:String(id)})),page:{next_cursor:second?null:'page two',has_more:!second}}));});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));const address=server.address();
 const projects=await readGlobalProfile({directory:root,dataDirectory:root,protect:b=>b,resolveBridge:()=>new URL('http://127.0.0.1:'+address.port)},'codex','/projects?limit=100');assert.equal(projects.length,101);assert.equal(projects[100].id,'future-project');assert.ok(seen[1].includes('cursor=page+two'));
});
