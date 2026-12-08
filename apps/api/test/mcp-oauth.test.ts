import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {authorizeMcp} from '../src/local/mcp-oauth.ts';
import {mcpCredentialScope,saveMcpCredential,readMcpCredential} from '../src/local/mcp-credential.ts';
import {SecretVault} from '../src/local/secrets.ts';

const config={resource:'https://mcp.example.com/api',authorizationEndpoint:'https://id.example.com/authorize',
  tokenEndpoint:'https://id.example.com/token',clientId:'registered-native-client',scope:'tools:read'};
test('native OAuth callback rejects foreign state and binds a single PKCE code exchange to the selected MCP resource',async()=>{
  let challenge='',redirect='';
  const result=await authorizeMcp({...config,openBrowser:async url=>{
    const params=url.searchParams;
    challenge=params.get('code_challenge')!;redirect=params.get('redirect_uri')!;
    assert.equal(params.get('resource'),config.resource);assert.equal(params.get('code_challenge_method'),'S256');
    const callback=new URL(redirect);callback.search=new URLSearchParams({state:'unrelated',code:'sample'}).toString();
    assert.equal((await fetch(callback)).status,400);
    callback.searchParams.set('state',params.get('state')!);
    assert.equal((await fetch(callback)).status,200);
  },exchange:async(endpoint,form)=>{
    assert.equal(endpoint,config.tokenEndpoint);assert.equal(form.get('redirect_uri'),redirect);
    assert.equal(form.get('resource'),config.resource);assert.equal(form.get('code'),'sample');
    assert.equal(createHash('sha256').update(form.get('code_verifier')!).digest('base64url'),challenge);
    return Buffer.from('{"access_token":"test-only","token_type":"Bearer","expires_in":300}');
  }});
  assert.equal(result.access_token,'test-only');
});
test('native OAuth denies cancellation and mismatched authorization endpoints without exchanging a code',async()=>{
  const exchange=async()=>{throw Error('unexpected exchange');};
  await assert.rejects(authorizeMcp({...config,exchange,openBrowser:async url=>{
    const callback=new URL(url.searchParams.get('redirect_uri')!);
    callback.search=new URLSearchParams({state:url.searchParams.get('state')!,error:'access_denied'}).toString();
    await fetch(callback);
  }}),/TOOL_OAUTH_DENIED/);
  await assert.rejects(authorizeMcp({...config,tokenEndpoint:'https://elsewhere.example.com/token',exchange,openBrowser:async()=>{throw Error();}}),/CONFIGURATION/);
});
test('Windows vault scopes, encrypts and expires MCP access tokens and omits refresh tokens',{skip:process.platform!=='win32'},t=>{
  const root=mkdtempSync(join(tmpdir(),'acb-mcp-vault-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const key=(session:string,revision:number)=>mcpCredentialScope('p',session,revision,'entry','sha',config.resource);
  const scope=key('s',1),vault=new SecretVault(root),token='local-fixture-token';
  saveMcpCredential(vault,scope,{access_token:token,token_type:'Bearer',expires_in:30,refresh_token:'never-store'},1000);
  assert.equal(readMcpCredential(vault,scope,2000),token);
  assert.equal(readMcpCredential(vault,key('other',1),2000),null);
  assert.equal(readMcpCredential(vault,key('s',2),2000),null);
  assert.equal(readMcpCredential(vault,scope,31000),null);
  assert.ok(!readFileSync(join(root,'secrets','mcp-'+scope+'.dpapi')).includes(token));
  assert.ok(!vault.get('mcp-'+scope).includes('never-store'));
});
