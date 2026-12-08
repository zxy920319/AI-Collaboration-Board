import '../../../experiments/prepare-scratch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,readFile,rm,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {configureSqliteReads,openStore} from '../src/local/store.ts';
const temporary=fileURLToPath(new URL('../../../tmp/',import.meta.url));

test('bounded mapped connections preserve WAL commit visibility and read-only source bytes',async t=>{
 const root=await mkdtemp(join(resolve(temporary),'sqlite-read-settings-')),file=join(root,'source.sqlite');
 t.after(async()=>{assert.equal(resolve(root,'..'),resolve(temporary));await rm(root,{recursive:true,force:true});});
 const writer=new DatabaseSync(file);let reader:DatabaseSync|undefined;
 try{
  writer.exec('PRAGMA journal_mode=WAL;CREATE TABLE values_under_test(id INTEGER PRIMARY KEY,body TEXT)');
  writer.prepare('INSERT INTO values_under_test VALUES (1,?)').run('原始'.repeat(5000));writer.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  reader=new DatabaseSync(file,{readOnly:true,allowExtension:false});configureSqliteReads(writer);configureSqliteReads(reader);
  const mapped=Number(reader.prepare('PRAGMA mmap_size').get()?.mmap_size??0);assert.ok(mapped>=0&&mapped<=1073741824);
  if(process.platform==='win32')assert.ok(mapped>0,'Supported Windows runtime must actually enable the bounded mapping');
  assert.equal(reader.prepare('SELECT length(body) n FROM values_under_test').get()!.n,10000);
  writer.exec("BEGIN IMMEDIATE;UPDATE values_under_test SET body='uncommitted'");
  assert.equal(reader.prepare('SELECT length(body) n FROM values_under_test').get()!.n,10000);writer.exec('ROLLBACK');
  writer.exec("BEGIN IMMEDIATE;UPDATE values_under_test SET body='committed';COMMIT");
  assert.equal(reader.prepare('SELECT body FROM values_under_test').get()!.body,'committed');
  assert.throws(()=>reader!.exec("UPDATE values_under_test SET body='forbidden'"),/readonly|read.only/i);
 }finally{reader?.close();writer.close();}
 const before=createHash('sha256').update(await readFile(file)).digest('hex'),check=new DatabaseSync(file,{readOnly:true,allowExtension:false});
 try{configureSqliteReads(check);assert.equal(check.prepare('SELECT body FROM values_under_test').get()!.body,'committed');}finally{check.close();}
 assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),before);
 await unlink(file); // Closing the configured connections must release Windows file mappings.
});

test('managed stores retain FULL WAL durability and in-memory databases use the ordinary fallback',async t=>{
 const root=await mkdtemp(join(resolve(temporary),'sqlite-store-settings-'));t.after(async()=>{assert.equal(resolve(root,'..'),resolve(temporary));await rm(root,{recursive:true,force:true});});
 const store=openStore(join(root,'board.sqlite'));try{assert.ok(store.identity.owner_id);assert.equal(store.db.prepare('PRAGMA synchronous').get()!.synchronous,2);assert.equal(store.db.prepare('PRAGMA journal_mode').get()!.journal_mode,'wal');}finally{store.close();}
 const memory=new DatabaseSync(':memory:');try{memory.exec('CREATE TABLE local_only(value TEXT);INSERT INTO local_only VALUES (\'retained\')');configureSqliteReads(memory);assert.equal(memory.prepare('SELECT value FROM local_only').get()!.value,'retained');}finally{memory.close();}
});
