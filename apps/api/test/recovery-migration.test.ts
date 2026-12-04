import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {migrate,migrations} from '../src/local/store.ts';
import {registerMutationFunctions} from '../src/local/mutation-audit.ts';

test('forward recovery migration27 preserves all26checksums, existing work and trigger behavior across a failed upgrade',()=>{
 assert.equal(migrations.at(-1)?.version,27,'Recovery must be a new forward migration');const db=new DatabaseSync(':memory:');registerMutationFunctions(db);db.exec('PRAGMA foreign_keys=ON');try{
  migrate(db,migrations.slice(0,26));const owner=randomUUID(),workspace=randomUUID(),id=randomUUID();db.prepare('INSERT INTO local_identity(singleton,owner_id,workspace_id) VALUES(1,?,?)').run(owner,workspace);db.prepare('INSERT INTO projects(id,workspace_id,key,name,description,default_ticket_type,background,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id,workspace,'EXISTING','Original work','','general',JSON.stringify({kind:'solid',asset_id:null,color:'#f5f2eb',shade_percent:0,photographer:null,source_url:null}),'2026-12-04T00:00:00.000Z');
  const before=db.prepare('SELECT * FROM schema_migrations ORDER BY version').all(),project=db.prepare('SELECT * FROM projects').all(),triggers=db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='trigger' ORDER BY name").all();assert.throws(()=>migrate(db,[...migrations.slice(0,26),{version:27,sql:migrations[26]!.sql+'; INSERT INTO missing_recovery_fault VALUES(1);'}]));assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,26);assert.deepEqual(db.prepare('SELECT * FROM schema_migrations ORDER BY version').all(),before);assert.deepEqual(db.prepare('SELECT * FROM projects').all(),project);assert.deepEqual(db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='trigger' ORDER BY name").all(),triggers);
  migrate(db,migrations);assert.deepEqual(db.prepare('SELECT * FROM schema_migrations WHERE version<=26 ORDER BY version').all(),before);assert.deepEqual(db.prepare('SELECT * FROM projects').all(),project);const count=db.prepare('SELECT count(*) n FROM project_activity').get()!.n;db.prepare('UPDATE projects SET name=?,row_version=row_version+1 WHERE id=?').run('Still auditable',id);assert.equal(db.prepare('SELECT count(*) n FROM project_activity').get()!.n,Number(count)+1);
 }finally{db.close();}
});

test('internal recovery activity guard is synchronous, local to the connection and always resets after a thrown write',async()=>{
 assert.equal(migrations.at(-1)?.version,27);const {withRestoreActivitySuppressed}=await import('../src/local/mutation-audit.ts'),a=new DatabaseSync(':memory:'),b=new DatabaseSync(':memory:');registerMutationFunctions(a);registerMutationFunctions(b);try{
  assert.equal(a.prepare('SELECT acb_restore_mode() value').get()!.value,0);assert.throws(()=>withRestoreActivitySuppressed(a,()=>{assert.equal(a.prepare('SELECT acb_restore_mode() value').get()!.value,1);assert.equal(b.prepare('SELECT acb_restore_mode() value').get()!.value,0);throw Error('Owned rollback fault');}));assert.equal(a.prepare('SELECT acb_restore_mode() value').get()!.value,0);
 }finally{a.close();b.close();}
});
