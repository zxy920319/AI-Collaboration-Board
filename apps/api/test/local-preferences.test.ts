import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {localFixture} from './local-fixture.ts';
import {exportFixture} from './export-fixture.ts';
import {contentHash} from '../src/local/canonical.ts';

test('locale-only owner receipts preserve empty-workspace recovery while foreign or business receipts still block it',async t=>{
 const source=await exportFixture(t),target=await localFixture(t),bundle=(await source.read('/workspace/export')).json().data,original=(await target.read('/local/app')).json().data,preferenceKey=randomUUID(),changed=await target.write('PATCH','/local/preferences',{locale:'zh-CN'},original.etag,preferenceKey);assert.equal(changed.statusCode,200,changed.body);
 const preview=await target.write('POST','/workspace/import/preview',bundle);assert.equal(preview.statusCode,200,preview.body);assert.equal(preview.json().data.can_apply,true,'Changing interface language creates no business records and must not consume recovery eligibility');
 const expectedScope=`${target.store.identity.workspace_id}:${target.store.identity.owner_id}:PATCH:/api/v1/local/preferences`,receipt=target.store.db.prepare('SELECT * FROM idempotency WHERE key=?').get(preferenceKey)!;assert.equal(receipt.scope,expectedScope);
 for(const scope of [expectedScope+':other',`${target.store.identity.workspace_id}:foreign-owner:PATCH:/api/v1/local/preferences`,`${target.store.identity.workspace_id}:${target.store.identity.owner_id}:POST:/api/v1/projects`]){const key=randomUUID();target.store.db.prepare('INSERT INTO idempotency VALUES (?,?,?,?)').run(scope,key,String(receipt.input_hash),String(receipt.response));const blocked=await target.write('POST','/workspace/import/preview',bundle);assert.equal(blocked.statusCode,200,blocked.body);assert.equal(blocked.json().data.can_apply,false,scope);target.store.db.prepare('DELETE FROM idempotency WHERE scope=? AND key=?').run(scope,key);}
 const result=await target.write('POST','/workspace/import/apply',{preview_hash:contentHash(bundle),import_bundle:bundle});assert.equal(result.statusCode,200,result.body);assert.ok((await target.read('/projects')).json().data.length>0);const occupied=await target.write('POST','/workspace/import/preview',bundle);assert.equal(occupied.json().data.can_apply,false);assert.equal(target.store.db.prepare('SELECT count(*) n FROM agent_tokens').get()!.n,0);assert.equal(target.store.db.prepare('SELECT count(*) n FROM directory_grants').get()!.n,0);
});
test('owner preference uses strict existing contract, conditional version and original-key replay without changing source records',async t=>{
 const f=await exportFixture(t),source=f.store.db.prepare('SELECT * FROM spec_revisions ORDER BY rowid').all(),original=(await f.read('/local/app')).json().data,key=randomUUID();const changed=await f.write('PATCH','/local/preferences',{locale:'zh-CN'},original.etag,key);assert.equal(changed.statusCode,200,changed.body);assert.equal(changed.json().data.locale,'zh-CN');assert.notEqual(changed.json().data.etag,original.etag);const stale=await f.write('PATCH','/local/preferences',{locale:'en'},original.etag);assert.equal(stale.statusCode,412);const replay=await f.write('PATCH','/local/preferences',{locale:'zh-CN'},original.etag,key);assert.equal(replay.statusCode,200,replay.body);assert.equal(replay.json().meta.replayed,true);assert.equal((await f.write('PATCH','/local/preferences',{locale:'en'},changed.json().data.etag,key)).statusCode,409);assert.deepEqual(f.store.db.prepare('SELECT * FROM spec_revisions ORDER BY rowid').all(),source);assert.equal((await f.read('/local/app')).json().data.locale,'zh-CN');
 for(const body of [{locale:'fr'},{locale:'en',body:'must not edit documents'},{locale:null}])assert.equal((await f.write('PATCH','/local/preferences',body,changed.json().data.etag)).statusCode,400);const noKey=await f.app.inject({method:'PATCH',url:'/api/v1/local/preferences',headers:{...f.headers,'if-match':changed.json().data.etag},payload:{locale:'en'}});assert.equal(noKey.statusCode,428);assert.equal((await f.write('PATCH','/local/preferences',{locale:'en'})).statusCode,428);
 const agent=await f.app.inject({method:'PATCH',url:'/api/v1/local/preferences',headers:{...f.headers,authorization:'Bearer '+f.credential.token_secret,'idempotency-key':randomUUID(),'if-match':changed.json().data.etag},payload:{locale:'en'}});assert.equal(agent.statusCode,403);assert.equal((await f.read('/local/app')).json().data.locale,'zh-CN');
});
test('revocation immediately before the conditional locale command leaves the preference and receipt unchanged',async t=>{
 let revoke=false;const f=await localFixture(t,Date.now,app=>app.addHook('preHandler',async request=>{if(revoke&&request.method==='PATCH'&&request.url==='/api/v1/local/preferences')f.store.db.exec('UPDATE owner_sessions SET revoked=1');})),current=(await f.read('/local/app')).json().data,before=f.store.db.prepare('SELECT count(*) n FROM idempotency').get()!.n;revoke=true;const response=await f.write('PATCH','/local/preferences',{locale:'zh-CN'},current.etag);assert.equal(response.statusCode,401,response.body);assert.equal(f.store.db.prepare('SELECT locale FROM local_identity').get()!.locale,current.locale);assert.equal(f.store.db.prepare('SELECT count(*) n FROM idempotency').get()!.n,before);
});

test('installer metadata remains consistent across authoritative reads and locale writes',async t=>{
 const f=await localFixture(t,Date.now,undefined,{installation:'installer'});
 const original=(await f.read('/local/app')).json().data;
 assert.equal(original.installation,'installer');
 const result=await f.write('PATCH','/local/preferences',{locale:'zh-CN'},original.etag);
 assert.equal(result.statusCode,200,result.body);
 assert.equal(result.json().data.installation,'installer');
 assert.equal((await f.read('/local/app')).json().data.etag,result.json().data.etag);
});
