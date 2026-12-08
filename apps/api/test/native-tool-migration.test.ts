import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {migrate,migrations,type Store} from '../src/local/store.ts';
import {registerMutationFunctions} from '../src/local/mutation-audit.ts';
import {localFixture} from './local-fixture.ts';
import {exportTableInventory} from '../src/local/export-inventory.ts';

test('native tool forward migration preserves old immutable reports and audit boundaries and rolls back a late failure',async t=>{
 assert.equal(migrations.at(-1)!.version,30);
 const db=new DatabaseSync(':memory:');registerMutationFunctions(db);migrate(db,migrations.slice(0,27));
 const identity={owner_id:randomUUID(),workspace_id:randomUUID()};db.prepare('INSERT INTO local_identity(singleton,owner_id,workspace_id) VALUES (1,?,?)').run(identity.owner_id,identity.workspace_id);
 const store:Store={db,identity,close:()=>db.close()},f=await localFixture(t,Date.now,undefined,{store});
 const project=(await f.write('POST','/projects',{name:'Old tool reports',key:'OLDREPORT',default_ticket_type:'general'})).json().data,agent=(await f.write('POST','/agents',{name:'Old agent'})).json().data,session=(await f.write('POST','/projects/'+project.id+'/sessions',{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
 const report=await f.write('POST','/sessions/'+session.id+'/tool-reports',{manifest_revision:0,observations:[]});assert.equal(report.statusCode,201,report.body);
 const original=db.prepare('SELECT * FROM tool_environment_reports').all(),activity=Number(db.prepare('SELECT count(*) n FROM project_activity').get()!.n);
 const faulty=[...migrations.slice(0,27),{...migrations[27]!,sql:migrations[27]!.sql+'; SELECT * FROM deliberately_missing_native_tool_table;'}];
 assert.throws(()=>migrate(db,faulty));assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,27);assert.deepEqual(db.prepare('SELECT * FROM tool_environment_reports').all(),original);assert.equal(db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name='native_tool_sync_intents'").get()!.n,0);
 migrate(db,migrations);assert.deepEqual(db.prepare('SELECT * FROM tool_environment_reports').all(),original);assert.equal(Number(db.prepare('SELECT count(*) n FROM project_activity').get()!.n),activity);
 const row=original[0]!;db.prepare('INSERT INTO tool_environment_reports(id,project_id,session_id,manifest_revision,actor_id,source,reported_at,observations,readiness) VALUES (?,?,?,?,?,?,?,?,?)').run(randomUUID(),row.project_id!,row.session_id!,row.manifest_revision!,row.actor_id!,'native_observed',row.reported_at!,row.observations!,row.readiness!);
 assert.equal(Number(db.prepare('SELECT count(*) n FROM project_activity').get()!.n),activity+1);
 assert.throws(()=>db.prepare('UPDATE tool_environment_reports SET source=?').run('owner_confirmed'),/IMMUTABLE_REPORT/);assert.throws(()=>db.prepare('DELETE FROM tool_environment_reports').run(),/IMMUTABLE_REPORT/);
 assert.ok(Object.values(exportTableInventory.native_tool_sync_intents!.columns).every(value=>value==='exclude'));
});
