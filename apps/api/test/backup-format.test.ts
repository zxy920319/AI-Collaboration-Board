import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {exportFixture} from './export-fixture.ts';
import {captureSqlite} from '../src/local/backup-capture.ts';
import {validateSnapshotFile} from '../src/local/backup-validate.ts';
import {writeBackupPayload,inspectBackupPayload} from '../src/local/backup-format.ts';
async function fixture(t:any){const f=await exportFixture(t),directory=await mkdtemp(join(tmpdir(),'acb-owned-backup-format-'));t.after(async()=>{assert.equal(resolve(directory),directory);assert.equal(dirname(directory),resolve(tmpdir()));await rm(directory,{recursive:true,force:true});});const database=join(directory,'database.sqlite');await captureSqlite(f.store,database);const descriptor=await validateSnapshotFile(database),drafts=Buffer.from(JSON.stringify({owner:f.store.identity.owner_id,drafts:{'acb:draft:v1:new-project':JSON.stringify({values:{name:'Exact private draft'},pending:null,uncertain:false})}}));return {f,directory,database,descriptor,drafts,payload:join(directory,'payload.bin')};}
test('physical payload frames exact database/draft bytes and a bounded manifest without any extraction filenames',async t=>{
 const f=await fixture(t);await writeBackupPayload(f.database,f.descriptor,f.drafts,f.payload);const inspected=await inspectBackupPayload(f.payload),bytes=await readFile(f.payload);assert.equal(inspected.manifest.database.sha256,f.descriptor.sha256);assert.equal(inspected.manifest.drafts.owner_id,f.f.store.identity.owner_id);assert.equal(inspected.manifest.drafts.sha256,createHash('sha256').update(f.drafts).digest('hex'));assert.deepEqual(bytes.subarray(inspected.database_offset,inspected.database_offset+f.descriptor.byte_length),await readFile(f.database));assert.deepEqual(bytes.subarray(inspected.drafts_offset),f.drafts);assert.equal(inspected.manifest.policy.runtime,'inactive_on_restore');assert.equal(JSON.stringify(inspected.manifest).includes(f.directory),false);assert.equal(Object.hasOwn(inspected.manifest.database,'path'),false);
});
test('payload rejects changed database bytes, malformed or oversized draft records and existing destinations without replacing anything',async t=>{
 const f=await fixture(t);for(const drafts of [Buffer.from('{}'),Buffer.from(JSON.stringify({owner:f.f.store.identity.owner_id,drafts:{bad:'not a native draft'}})),Buffer.alloc(2*1024*1024+1,32)])await assert.rejects(writeBackupPayload(f.database,f.descriptor,drafts,f.payload));const bytes=await readFile(f.database);bytes[100]=bytes[100]!^1;await writeFile(f.database,bytes);await assert.rejects(writeBackupPayload(f.database,f.descriptor,f.drafts,f.payload),/BACKUP_CHECKSUM_MISMATCH/);await assert.rejects(stat(f.payload));await writeFile(f.payload,'Existing selected output');await assert.rejects(writeBackupPayload(f.database,f.descriptor,f.drafts,f.payload));assert.equal(await readFile(f.payload,'utf8'),'Existing selected output');
});
test('payload inspection refuses unsupported formats, oversized metadata, extra paths and truncated parts',async t=>{
 const f=await fixture(t);await writeBackupPayload(f.database,f.descriptor,f.drafts,f.payload);const original=await readFile(f.payload),length=original.readUInt32BE(8),manifest=JSON.parse(original.subarray(12,12+length).toString('utf8'));for(const name of ['version','path','truncated','header']){let changed:Buffer;if(name==='truncated')changed=original.subarray(0,original.length-1);else if(name==='header'){changed=Buffer.from(original);changed.writeUInt32BE(1024*1024,8);}else{const bad=structuredClone(manifest);if(name==='version')bad.format_version=999;else bad.database.path='../../outside.sqlite';const encoded=Buffer.from(JSON.stringify(bad)),prefix=Buffer.from(original.subarray(0,12));prefix.writeUInt32BE(encoded.length,8);changed=Buffer.concat([prefix,encoded,original.subarray(12+length)]);}const file=join(f.directory,name+'.bin');await writeFile(file,changed);await assert.rejects(inspectBackupPayload(file));}
});

test('native private-point framing accepts only a valid explicit backup UUID',async t=>{
 const f=await fixture(t);await assert.rejects(writeBackupPayload(f.database,f.descriptor,f.drafts,f.payload,{backupId:'not-a-uuid'}),/INVALID_BACKUP_MANIFEST/);
 const id='12345678-1234-4234-8234-123456789abc';await writeBackupPayload(f.database,f.descriptor,f.drafts,f.payload,{backupId:id});assert.equal((await inspectBackupPayload(f.payload)).manifest.backup_id,id);
});
