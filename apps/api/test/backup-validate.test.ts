import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {exportCompletedFixture} from './export-fixture.ts';
import {captureSqlite} from '../src/local/backup-capture.ts';
import {validateSnapshotFile} from '../src/local/backup-validate.ts';
import {openStore} from '../src/local/store.ts';
import {withRestoreActivitySuppressed} from '../src/local/mutation-audit.ts';
async function fixture(t:any){const source=await exportCompletedFixture(t),directory=await mkdtemp(join(tmpdir(),'acb-owned-backup-validation-'));t.after(async()=>{assert.equal(resolve(directory),directory);assert.equal(dirname(directory),resolve(tmpdir()));await rm(directory,{recursive:true,force:true});});const file=join(directory,'snapshot.sqlite');await captureSqlite(source.store,file);return {source,directory,file};}
test('physical snapshot validation checks complete actual table counts, immutable originals and attachment bytes',async t=>{
 const f=await fixture(t),result=await validateSnapshotFile(f.file),bytes=await readFile(f.file);assert.equal(result.schema_version,27);assert.equal(result.sha256,createHash('sha256').update(bytes).digest('hex'));assert.equal(result.byte_length,bytes.length);assert.equal(result.table_counts.projects,2);assert.equal(result.table_counts.attachments,1);assert.equal(result.table_counts.schema_migrations,27);assert.equal(result.attachments_checked,1);assert.ok(result.originals_checked>10);assert.equal(result.legacy_checksums_unavailable,0);
});
test('future physical schema and an unexpected added trigger refuse before recovery can write',async t=>{
 const f=await fixture(t),db=new DatabaseSync(f.file);db.exec('PRAGMA user_version=999');db.close();await assert.rejects(validateSnapshotFile(f.file),/BACKUP_SCHEMA_UNSUPPORTED/);const current=new DatabaseSync(f.file);current.exec("PRAGMA user_version=27; CREATE TRIGGER owned_extra_trigger AFTER INSERT ON agents BEGIN SELECT 1; END;");current.close();await assert.rejects(validateSnapshotFile(f.file),/BACKUP_SCHEMA_MISMATCH/);
});
test('changed original revision checksum and attachment bytes refuse even in an otherwise valid physical database',async t=>{
 for(const kind of ['revision','attachment']){const f=await fixture(t),db=new DatabaseSync(f.file),trigger=kind==='revision'?'spec_revisions_immutable_update':'attachment_immutable_update',sql=String(db.prepare("SELECT sql FROM sqlite_schema WHERE name=?").get(trigger)!.sql);db.exec('DROP TRIGGER '+trigger);if(kind==='revision')db.prepare('UPDATE spec_revisions SET sha256=?').run('b'.repeat(64));else{const row=db.prepare('SELECT id,content FROM attachments LIMIT 1').get()!,bytes=Buffer.from(row.content as Uint8Array);bytes[0]=bytes[0]!^1;db.prepare('UPDATE attachments SET content=? WHERE id=?').run(bytes,String(row.id));}db.exec(sql);db.close();await assert.rejects(validateSnapshotFile(f.file),/BACKUP_CHECKSUM_MISMATCH/);assert.equal((await f.source.read(f.source.base)).statusCode,200);}
});
test('foreign-key-valid hierarchy cycles and missing or cyclic JSON dependencies refuse physical recovery',async t=>{
 for(const fault of ['node-cycle','missing-dependency','dependency-cycle']){const f=await fixture(t),s=openStore(f.file);try{withRestoreActivitySuppressed(s.db,()=>{if(fault==='node-cycle')s.db.prepare('UPDATE nodes SET parent_id=id').run();else{const row=s.db.prepare('SELECT record FROM tickets WHERE id=?').get(f.source.parent.id)!,r=JSON.parse(String(row.record));r.definition.depends_on_ids=[fault==='missing-dependency'?'00000000-0000-4000-8000-000000000001':f.source.parent.id];s.db.prepare('UPDATE tickets SET record=? WHERE id=?').run(JSON.stringify(r),f.source.parent.id);}});}finally{s.close();}await assert.rejects(validateSnapshotFile(f.file),/BACKUP_GRAPH_INVALID/);}
});
