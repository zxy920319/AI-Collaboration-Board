import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as identities from '../src/identities.js';
import {setLocale} from '../src/locale.js';
const project={id:'owned-project',name:'项目 / Original project'},data={agents:[{id:'owned-agent',name:'工具 / Original tool',disabled:false}],tokens:[{id:'owned-token',agent_id:'owned-agent',prefix:'original-prefix',expires_at:'2099-01-01T00:00:00Z',revoked:false,project_grants:[{project_id:project.id,scopes:['read','claim']}]}],sessions:[{id:'owned-session',agent_id:'owned-agent',binding_mode:'unbound'}],credentials:[{id:'owned-credential',session_id:'owned-session',token_id:'owned-token',agent_id:'owned-agent',prefix:'original-session-prefix',revoked:false,expires_at:'2099-01-01T00:00:00Z'}],acks:[]},active={project,...data};
test('identity panel localizes capability and credential status without inventing a Codex connection',()=>{assert.equal(typeof identities.identityPanel,'function');const before=JSON.stringify({project,data});setLocale('en');const html=identities.identityPanel(project,data,{published:null});for(const label of ['data-identity-panel','Collaboration identities and credentials','Add tool identity','工具 / Original tool','Not connected to Codex','Runtime status unknown','Published version not checked','original-prefix','Active'])assert.ok(html.includes(label),label);setLocale('zh-CN');assert.ok(identities.identityPanel(project,data,{published:null}).includes('协作身份与凭据'));assert.equal(JSON.stringify({project,data}),before);});
test('identity forms translate action labels but retain original draft, grant scope codes and request identity',()=>{assert.equal(typeof identities.identityForm,'function');const state={kind:'token-new',path:'/agents/owned-agent/tokens',record:data.agents[0],values:{plan:true,claim:true},pending:{key:'original-key',body:'{"scopes":["read","claim"]}'},conflict:true},before=JSON.stringify(state);setLocale('en');const html=identities.identityForm(state,active);for(const label of ['Issue tool credential','Allow claiming assigned tasks','Allow planning tasks and Specs','Review latest state and keep input','Retry original request','工具 / Original tool','项目 / Original project','id="token-claim" name="claim" type="checkbox" checked'])assert.ok(html.includes(label),label);setLocale('zh-CN');assert.ok(identities.identityForm(state,active).includes('允许认领指定任务'));assert.equal(JSON.stringify(state),before);});
test('one-time credential output is verbatim in both languages and replay never invents missing plaintext',()=>{assert.equal(typeof identities.identityForm,'function');const state={result:{prefix:'owned-prefix',token_secret:'owned-one-time-secret<&>'}},before=JSON.stringify(state);setLocale('en');const en=identities.identityForm(state,active);assert.ok(en.includes('One-time credential'));assert.ok(en.includes('owned-one-time-secret&lt;&amp;&gt;'));assert.ok(en.includes('autocomplete="off"'));const replay=identities.identityForm({result:{prefix:'owned-prefix'}},active);assert.ok(replay.includes('plaintext cannot be read again'));assert.ok(!replay.includes('id="issued-secret"'));setLocale('zh-CN');assert.ok(identities.identityForm(state,active).includes('owned-one-time-secret&lt;&amp;&gt;'));assert.equal(JSON.stringify(state),before);});

test('sessions are observed automatically without manual pairing controls',()=>{
 for(const locale of ['en','zh-CN']) {
  setLocale(locale);
  const html=identities.identityPanel(project,data,{published:null});
  assert.ok(html.includes('data-session="owned-session"'));
  for(const action of ['session-new','credential-new','credential-state'])assert.ok(!html.includes('data-identity="'+action+'"'),action);
  assert.ok(!html.includes('original-session-prefix'));
 }
 setLocale('zh-CN');
});


test('managed Codex conversations remain creatable without external pairing controls',()=>{
 setLocale('en');
 const html=identities.identityPanel(project,data,{published:null});
 assert.ok(html.includes('data-identity="managed-new"'));
 const form=identities.identityForm({kind:'managed-new',path:'/projects/owned-project/sessions',values:{agent_id:'owned-agent'}},active);
 assert.ok(form.includes('name="agent_id"'));
 assert.ok(!form.includes('name="provider"'));
 assert.ok(!form.includes('name="token_id"'));
 setLocale('zh-CN');
});
