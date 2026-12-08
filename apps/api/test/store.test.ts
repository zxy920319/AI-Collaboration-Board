import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openStore, migrate, migrations } from '../src/local/store.ts';

test('SQLite persists a single owner and workspace across restarts without external database', t => {
  const dir=mkdtempSync(join(tmpdir(),'acb-store-'));
  const file=join(dir,'board.sqlite');let store=openStore(file);
  const identity=store.identity;
  assert.equal(store.db.prepare('PRAGMA foreign_keys').get()?.foreign_keys,1);
  assert.equal(store.db.prepare('PRAGMA journal_mode').get()?.journal_mode,'wal');
  assert.equal(store.db.prepare('PRAGMA busy_timeout').get()?.timeout,5000);
  store.close();store=openStore(file);t.after(()=>{store.close();assert.ok(dir.startsWith(join(tmpdir(),'acb-store-')));rmSync(dir,{recursive:true,force:true});});
  assert.deepEqual(store.identity,identity);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM local_identity').get()?.n,1);
});

test('migration failure rolls back DDL and data and can retry without losing existing content', () => {
  const db=new DatabaseSync(':memory:');
  try {
    migrate(db,[{version:1,sql:'CREATE TABLE keep(value TEXT); INSERT INTO keep VALUES (\'retained\');'}]);
    assert.throws(()=>migrate(db,[{version:1,sql:'CREATE TABLE keep(value TEXT); INSERT INTO keep VALUES (\'retained\');'}, {version:2,sql:'CREATE TABLE half(value TEXT); INSERT INTO absent VALUES (1);'}]));
    assert.equal(db.prepare('SELECT value FROM keep').get()?.value,'retained');
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='half'").get()?.n,0);
    assert.equal(db.prepare('PRAGMA user_version').get()?.user_version,1);
    migrate(db,[{version:1,sql:'CREATE TABLE keep(value TEXT); INSERT INTO keep VALUES (\'retained\');'},{version:2,sql:'CREATE TABLE half(value TEXT);'}]);
    assert.equal(db.prepare('PRAGMA user_version').get()?.user_version,2);
    assert.throws(()=>migrate(db,[{version:1,sql:'changed migration'},{version:2,sql:'CREATE TABLE half(value TEXT);'}]),/MIGRATION_CHECKSUM/);
  } finally {db.close();}
});

test('older application refuses a future database schema', () => {
  const db=new DatabaseSync(':memory:');
  try {db.exec('PRAGMA user_version=999');assert.throws(()=>migrate(db,[]),/UNSUPPORTED_SCHEMA/);}
  finally {db.close();}
});

test('schema version is rechecked after acquiring the migration write lock',()=>{
  const db=new DatabaseSync(':memory:');const exec=db.exec.bind(db);
  db.exec=(sql:string)=>{if(sql==='BEGIN IMMEDIATE') exec('PRAGMA user_version=999');return exec(sql);};
  try {assert.throws(()=>migrate(db,[]),/UNSUPPORTED_SCHEMA/);}
  finally {db.close();}
});

test('board migration preserves legacy bodies/versions and creates canonical gap ranks exactly once',()=>{const db=new DatabaseSync(':memory:');try{migrate(db,migrations.slice(0,17));db.prepare('INSERT INTO local_identity(singleton,owner_id,workspace_id) VALUES (1,?,?)').run('owner','workspace');db.prepare("INSERT INTO projects(id,workspace_id,key,name,description,default_ticket_type,background,created_at) VALUES ('p','workspace','KEY','Project','','general','{}','2026-12-02T00:00:00Z')").run();for(let i=0;i<4;i++){const record={id:'c'+i,project_id:'p',parent_ticket_id:null,node_id:null,state:i===3?'backlog':'todo',board_column:'todo',row_version:7,task_version:3,etag:'old',definition:{description:'  Full original body '+i},position:0,...(i===1?{tags:['Preserve']}:{}),type:'general',title:'Title',key:'KEY-'+i,priority:'P2',attention:{kind:'none',summary:''},assignee:null,session_id:null};db.prepare("INSERT INTO tickets(id,project_id,position,record) VALUES (?,'p',0,?)").run(record.id,JSON.stringify(record));}migrate(db,migrations);const rows=db.prepare('SELECT position,record FROM tickets ORDER BY id').all();assert.deepEqual(rows.map(r=>r.position),[1024,3072,4096,2048]);for(let i=0;i<4;i++){const c=JSON.parse(String(rows[i]!.record));assert.equal(c.task_version,3);assert.equal(c.row_version,i===0?8:i===3?10:9);assert.equal(c.definition.description,'  Full original body '+i);assert.equal(c.position,rows[i]!.position);assert.equal(c.etag,'"ticket-c'+i+'-v'+(i===0?8:i===3?10:9)+'"');assert.equal(c.state,'todo');assert.deepEqual(c.tags,i===1?['Preserve']:[]);}migrate(db,migrations);assert.deepEqual(db.prepare('SELECT position,record FROM tickets ORDER BY id').all(),rows);}finally{db.close();}});
