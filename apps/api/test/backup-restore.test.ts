import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {exportNativeFixture} from './export-fixture.ts';
import {secureDataDirectory} from '../src/local/secrets.ts';
import {createPhysicalBackup} from '../src/local/backup-package.ts';
import {restorePhysicalBackup} from '../src/local/backup-restore.ts';
import {unsealBackupFile,sealBackupFile} from '../src/local/backup-crypto.ts';
import {inspectBackupPayload,writeBackupPayload} from '../src/local/backup-format.ts';
import {openStore} from '../src/local/store.ts';
import {registerMutationFunctions,withRestoreActivitySuppressed} from '../src/local/mutation-audit.ts';

async function fixture(t:any){
 const f=await exportNativeFixture(t),root=await mkdtemp(join(tmpdir(),'acb-owned-backup-restore-'));secureDataDirectory(root);
 t.after(async()=>{assert.equal(dirname(resolve(root)),resolve(tmpdir()));assert.match(root,/acb-owned-backup-restore-/);await rm(root,{recursive:true,force:true});});
 const password='owned restore archive passphrase',backup=join(root,'selected.acb'),target=join(root,'recovered'),drafts=Buffer.from(JSON.stringify({owner:f.store.identity.owner_id,drafts:{'acb:draft:v1:conversation':JSON.stringify({pending:{idempotency_key:'original-pending-key',body:{text:'Manual review only'}},uncertain:true})}}));
 return {f,root,password,backup,target,drafts,save:()=>createPhysicalBackup(f.store,root,backup,password,{readDrafts:async()=>drafts})};
}
test('isolated physical recovery preserves original bytes and order beyond the logical cap while disabling every old authority and command',async t=>{
 const x=await fixture(t),{f}=x;
 let ticket=(await f.read('/tickets/'+f.child.id)).json().data;ticket=await f.create('POST','/tickets/'+ticket.id+'/transition',{action:'prepare'},ticket.etag);ticket=await f.create('PATCH','/tickets/'+ticket.id,{assignee:{kind:'owner',id:f.store.identity.owner_id},session_id:null},ticket.etag);const context=(await f.read('/tickets/'+ticket.id+'/context')).json().data;
 const started=await f.create('POST','/tickets/'+ticket.id+'/start',{snapshot_id:context.snapshot_id,expected_assignment_epoch:ticket.assignment_epoch,workspace_report:{host_label:'owned',workspace_label:'restore',workspace_mode:'logical',checks_summary:'Owned restore test'}},ticket.etag);
 const large='original draft '.repeat(900000);f.store.db.prepare('UPDATE instructions SET draft_body=? WHERE project_id=?').run(large,f.p.id);
 const originals=f.store.db.prepare('SELECT * FROM spec_revisions ORDER BY rowid').all(),events=f.store.db.prepare('SELECT * FROM conversation_events ORDER BY rowid').all(),messages=f.store.db.prepare('SELECT record,sequence,sort_order FROM conversation_messages ORDER BY rowid').all();await x.save();
 const report=await restorePhysicalBackup(x.backup,x.root,x.target,x.password);assert.equal(report.runtime,'inactive');assert.equal(report.executions_stopped,1);assert.equal(report.requires_reauthentication,true);assert.equal(report.drafts_auto_replayed,false);
 assert.deepEqual(await readFile(join(x.target,'recovered-drafts.json')),x.drafts);assert.deepEqual(JSON.parse(await readFile(join(x.target,'drafts.json'),'utf8')),{owner:f.store.identity.owner_id,drafts:{}});
 for(let cycle=0;cycle<2;cycle++){const s=openStore(join(x.target,'board.sqlite'));try{
  assert.deepEqual(s.identity,f.store.identity);assert.deepEqual(s.db.prepare('SELECT * FROM spec_revisions ORDER BY rowid').all(),originals);assert.deepEqual(s.db.prepare('SELECT * FROM conversation_events ORDER BY rowid').all(),events);assert.deepEqual(s.db.prepare('SELECT record,sequence,sort_order FROM conversation_messages ORDER BY rowid').all(),messages);assert.equal(s.db.prepare('SELECT draft_body FROM instructions WHERE project_id=?').get(f.p.id)!.draft_body,large);
  for(const table of ['owner_sessions','agent_tokens','session_credentials','token_grants','directory_grants','tool_sync_grants','managed_threads','managed_bindings','provider_effects','idempotency','conversation_history_sync'])assert.equal(s.db.prepare('SELECT count(*) n FROM '+table).get()!.n,0,table);
  const session=JSON.parse(String(s.db.prepare('SELECT record FROM collaboration_sessions WHERE id=?').get(f.session.id)!.record));assert.equal(session.active,false);assert.equal(session.binding_mode,'unbound');assert.equal(session.writer_state,'none');assert.equal(session.provider_auth,'unknown');assert.equal(session.capabilities.turn_start,false);assert.equal(session.capabilities.provider_reply,false);
  const restored=JSON.parse(String(s.db.prepare('SELECT record FROM tickets WHERE id=?').get(ticket.id)!.record));assert.equal(restored.state,'blocked');assert.equal(restored.assignee,null);assert.equal(restored.assignment_epoch,started.ticket.assignment_epoch+1);assert.equal(s.db.prepare('SELECT state FROM executions WHERE id=?').get(started.execution.id)!.state,'stopped');
  const agent=s.db.prepare('SELECT * FROM agents WHERE id=?').get(f.agent.id)!;assert.equal(agent.disabled,1);assert.equal(agent.historical_only,1);
  const history=s.db.prepare("SELECT record FROM recovery_history WHERE collection='provider_effects' ORDER BY rowid").all().map(r=>JSON.parse(String(r.record)));assert.equal(history.length,4);assert.ok(history.every(r=>r.status==='unknown'));assert.equal(history[0].idempotency_key,f.key);assert.deepEqual(history[0].payload,f.input);assert.ok(!JSON.stringify(history).includes('native-receipt-export-secret'));
  assert.equal(s.db.prepare("SELECT count(*) n FROM provider_requests WHERE state='pending'").get()!.n,0);assert.deepEqual(s.db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{s.close();}}
 const recoveredBytes=await readFile(join(x.target,'board.sqlite'));for(const sentinel of ['native-connection-export-secret','native-receipt-export-secret','native-cursor-export-secret',String(f.store.db.prepare('SELECT verifier FROM agent_tokens LIMIT 1').get()!.verifier)])assert.equal(recoveredBytes.includes(Buffer.from(sentinel)),false,'No deleted runtime bytes: '+sentinel.slice(0,12));
 assert.equal(f.store.db.prepare('SELECT state FROM executions WHERE id=?').get(started.execution.id)!.state,'active');assert.ok(Number(f.store.db.prepare('SELECT count(*) n FROM provider_effects').get()!.n)>0);
});
test('missing or wrong password, corrupt bytes and occupied target preserve the source and leave no recovery staging',async t=>{
 const x=await fixture(t);await x.save();const initial=(await readdir(x.root)).sort();await assert.rejects(restorePhysicalBackup(x.backup,x.root,x.target,''),/BACKUP_CREDENTIAL_REQUIRED/);await assert.rejects(restorePhysicalBackup(x.backup,x.root,x.target,'wrong restore archive passphrase'));const bytes=await readFile(x.backup);bytes[bytes.length-20]=bytes[bytes.length-20]!^1;const corrupt=join(x.root,'corrupt.acb');await writeFile(corrupt,bytes);await assert.rejects(restorePhysicalBackup(corrupt,x.root,x.target,x.password));assert.deepEqual((await readdir(x.root)).sort(),[...initial,'corrupt.acb'].sort());await mkdir(x.target);await writeFile(join(x.target,'original.txt'),'Existing destination');await assert.rejects(restorePhysicalBackup(x.backup,x.root,x.target,x.password),/BACKUP_TARGET_EXISTS/);assert.equal(await readFile(join(x.target,'original.txt'),'utf8'),'Existing destination');assert.equal((await x.f.read(x.f.base)).statusCode,200);
});
test('authenticated archives with future schema or broken foreign keys refuse before target publication',async t=>{
 const x=await fixture(t);await x.save();const payload=join(x.root,'payload');await unsealBackupFile(x.backup,payload,x.password);const inspected=await inspectBackupPayload(payload),raw=await readFile(payload),database=join(x.root,'invalid.sqlite');
 for(const fault of ['future','foreign-key']){await writeFile(database,raw.subarray(inspected.database_offset,inspected.drafts_offset));const db=new DatabaseSync(database,{enableForeignKeyConstraints:false});registerMutationFunctions(db);try{if(fault==='future')db.exec('PRAGMA user_version=999');else withRestoreActivitySuppressed(db,()=>db.prepare("UPDATE nodes SET project_id='missing-project'").run());}finally{db.close();}const changed=await readFile(database),descriptor={...inspected.manifest.database,byte_length:changed.length,sha256:createHash('sha256').update(changed).digest('hex')},inner=join(x.root,fault+'.payload'),sealed=join(x.root,fault+'.acb');await writeBackupPayload(database,descriptor,x.drafts,inner);await sealBackupFile(inner,sealed,x.password);await assert.rejects(restorePhysicalBackup(sealed,x.root,x.target,x.password),fault==='future'?/BACKUP_SCHEMA_UNSUPPORTED/:/BACKUP_DATABASE_INVALID/);assert.ok(!(await readdir(x.root)).includes('recovered'));assert.ok(!(await readdir(x.root)).some(n=>n.startsWith('restore-stage-')));}
});
test('revoked permission and publication race preserve a competing destination without deleting its files',async t=>{
 const x=await fixture(t);await x.save();let calls=0;await assert.rejects(restorePhysicalBackup(x.backup,x.root,x.target,x.password,{assertAllowed:()=>{if(++calls===2)throw Error('OWNED_PERMISSION_REVOKED');}}),/OWNED_PERMISSION_REVOKED/);assert.ok(!(await readdir(x.root)).includes('recovered'));
 calls=0;await assert.rejects(restorePhysicalBackup(x.backup,x.root,x.target,x.password,{assertAllowed:async()=>{if(++calls===2){await mkdir(x.target);await writeFile(join(x.target,'winner'),'preserve');}}}),/BACKUP_TARGET_EXISTS/);assert.equal(await readFile(join(x.target,'winner'),'utf8'),'preserve');assert.ok(!(await readdir(x.root)).some(n=>n.startsWith('restore-stage-')));
});
