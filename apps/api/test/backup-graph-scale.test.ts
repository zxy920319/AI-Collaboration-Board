import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {validateBackupGraph} from '../src/local/backup-graph.ts';

test('physical graph safety budget accepts the specified ten-project target including classification nodes',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE nodes(id TEXT,project_id TEXT,parent_id TEXT); CREATE TABLE tickets(id TEXT,project_id TEXT,parent_ticket_id TEXT,record TEXT); CREATE TABLE specs(id TEXT,project_id TEXT)');
  const node=db.prepare('INSERT INTO nodes VALUES (?,?,NULL)'),ticket=db.prepare('INSERT INTO tickets VALUES (?,?,NULL,?)'),record=JSON.stringify({definition:{depends_on_ids:[],spec_ids:[]}});
  db.exec('BEGIN');
  for(let project=0;project<10;project++){
   for(let index=0;index<2000;index++)node.run('node-'+project+'-'+index,'project-'+project);
   for(let index=0;index<10000;index++)ticket.run('ticket-'+project+'-'+index,'project-'+project,record);
  }
  db.exec('COMMIT');
  assert.doesNotThrow(()=>validateBackupGraph(db));
  // Retain a hard metadata boundary before loading oversized adjacency.
  ticket.run('over-budget','project-0',record);
  assert.throws(()=>validateBackupGraph(db),/BACKUP_GRAPH_LIMIT/);
 }finally{db.close();}
});

test('graph validation bounds document reads and stops at the edge budget without reading later bodies',()=>{
 const db=new DatabaseSync(':memory:');let reads=0;
 try{
  db.function('observed_record',value=>{reads++;return value;});
  db.exec('CREATE TABLE nodes(id TEXT,project_id TEXT,parent_id TEXT); CREATE TABLE source_tickets(id TEXT,project_id TEXT,parent_ticket_id TEXT,record TEXT); CREATE VIEW tickets AS SELECT id,project_id,parent_ticket_id,observed_record(record) record FROM source_tickets; CREATE TABLE specs(id TEXT,project_id TEXT)');
  const insert=db.prepare('INSERT INTO source_tickets VALUES (?,?,NULL,?)'),record=JSON.stringify({definition:{depends_on_ids:[],spec_ids:[]},description:'Unrelated Chinese body 中文'.repeat(100)});
  for(let i=0;i<100;i++)insert.run('ticket-'+i,'project',record);
  validateBackupGraph(db);
  assert.ok(reads<=200,'each adjacency projection should evaluate each document only once per selected array: '+reads);
  reads=0;
  assert.throws(()=>validateBackupGraph(db,{vertices:120000,edges:1}),/BACKUP_GRAPH_LIMIT/);
  assert.ok(reads<=8,'stop reading bodies as soon as the bounded edge budget is exceeded: '+reads);
 }finally{db.close();}
});
test('streamed projections retain each independent SQL array boundary before semantic graph checks',()=>{
 const db=new DatabaseSync(':memory:');try{
  db.exec('CREATE TABLE nodes(id TEXT,project_id TEXT,parent_id TEXT); CREATE TABLE tickets(id TEXT,project_id TEXT,parent_ticket_id TEXT,record TEXT); CREATE TABLE specs(id TEXT,project_id TEXT)');
  const insert=db.prepare('INSERT INTO tickets VALUES (?,?,NULL,?)');
  for(const field of ['depends_on_ids','spec_ids'])for(const length of [400000,400001]){
   db.exec('DELETE FROM tickets');const values={depends_on_ids:[] as string[],spec_ids:[] as string[]};values[field as keyof typeof values]=['x'.repeat(length-4)];assert.equal(JSON.stringify(values[field as keyof typeof values]).length,length);
   insert.run('ticket','project',JSON.stringify({definition:values}));assert.throws(()=>validateBackupGraph(db),length===400001?/BACKUP_GRAPH_LIMIT/:/BACKUP_GRAPH_INVALID/);
  }
 }finally{db.close();}
});
