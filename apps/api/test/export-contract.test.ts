import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../src/local/store.ts';
import {exportTableInventory} from '../src/local/export-inventory.ts';
import {readFileSync} from 'node:fs';
import Fastify from 'fastify';

test('logical export explicitly accounts for every current table and column, including excluded authority and generated columns',()=>{
 const store=openStore(':memory:');try{
  const tables=store.db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row=>String(row.name));
  assert.deepEqual(Object.keys(exportTableInventory).sort(),tables);
  for(const name of tables){const entry=exportTableInventory[name]!;assert.ok(entry.reason.trim(),name);assert.deepEqual(Object.keys(entry.columns).sort(),store.db.prepare('PRAGMA table_xinfo('+JSON.stringify(name)+')').all().map(c=>String(c.name)).sort(),name);assert.ok(entry.collections.length>0||Object.values(entry.columns).every(v=>v==='exclude'||v==='derived'),name);}
 }finally{store.close();}
});

test('logical inventory excludes authentication secrets, effective grants, native connection capabilities and raw replay responses',()=>{
 for(const name of ['owner_sessions','agent_tokens','session_credentials','directory_grants','managed_threads','workspace_claims','token_grants'])assert.ok(Object.values(exportTableInventory[name]!.columns).every(v=>v==='exclude'),name);
 assert.equal(exportTableInventory.idempotency!.columns.response,'exclude');
 assert.equal(exportTableInventory.managed_bindings!.columns.connection_id,'exclude');
 assert.equal(exportTableInventory.conversation_messages!.columns.native_connection_id,'exclude');
 assert.equal(exportTableInventory.provider_requests!.columns.connection_id,'exclude');
 assert.ok(exportTableInventory.knowledge_candidates!.collections.includes('knowledge_candidates'));
 assert.ok(exportTableInventory.knowledge_candidate_revisions!.collections.includes('candidate_revisions'));
 assert.ok(exportTableInventory.retrospective_revisions!.collections.includes('retrospective_revisions'));
 assert.ok(exportTableInventory.attachments!.collections.includes('attachment_blobs'));
});

test('restorable records explicitly carry accepted-result pointers, source counters and immutable change notes',async()=>{
 const {exportSchemas:schemas}=await import('../src/local/export-schema.ts'),s=schemas as Record<string,any>,refs=s.ExportPayload.properties;
 const metadata={projects:['next_ticket_number'],tickets:['active_execution_id','current_completion_id','current_closure_id'],executions:['session_id'],specs:['published_title','row_version'],instructions:['row_version'],references:['row_version'],agents:['workspace_id','row_version'],spec_revisions:['change_note'],instruction_revisions:['change_note'],contexts:['id','ticket_id','sha256','content','created_at']};
 for(const [collection,keys]of Object.entries(metadata)){const model=s[String(refs[collection].items.$ref).slice(0,-1)];for(const key of keys)assert.ok(model.properties[key]&&model.required.includes(key),collection+'.'+key+' must not be inferred from etags or latest history');}
});

test('complete logical payload and manifest cover every typed table policy and use closed immutable-history schemas',async t=>{
 const documented=JSON.parse(readFileSync(new URL('../../../AI-Collaboration-Board-Docs/contracts/openapi.json',import.meta.url),'utf8')).components.schemas;
 const payload=documented.ExportPayload,collections=Object.keys(payload.properties),used=[...new Set(Object.values(exportTableInventory).flatMap(p=>p.collections))];
 for(const name of used)assert.ok(collections.includes(name),'Missing logical collection '+name);
 assert.deepEqual([...payload.required].sort(),collections.toSorted());assert.deepEqual([...documented.BundleManifestEntry.properties.collection.enum].sort(),collections.toSorted());
 for(const name of ['knowledge_candidates','candidate_revisions','retrospective_revisions','spec_import_sources','execution_ack_reports','provider_effects','binding_history'])assert.ok(payload.properties[name]?.items?.$ref,name);
 const {exportSchemas}=await import('../src/local/export-schema.ts');
 const convert=(v:any):any=>Array.isArray(v)?v.map(convert):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='$ref'?'#/components/schemas/'+String(x).slice(0,-1):convert(x)])):v;
 for(const [name,schema]of Object.entries(exportSchemas))assert.deepEqual(documented[name],convert(schema),name);
 const app=Fastify({ajv:{customOptions:{removeAdditional:false,coerceTypes:false}}});t.after(()=>app.close());
 for(const [name,schema]of Object.entries(exportSchemas))app.addSchema({...schema,$id:name});app.post('/validate',{schema:{body:{$ref:'ExportBundle#'}}},async request=>({body:request.body}));
 const empty=Object.fromEntries(collections.map(k=>[k,[]])),bundle={schema_version:2,exported_at:'2026-12-04T00:00:00.000Z',manifest:collections.map(collection=>({collection,count:0,sha256:'a'.repeat(64)})),payload:empty};
 assert.equal((await app.inject({method:'POST',url:'/validate',payload:bundle})).statusCode,200,'All export references compile with empty bounded collections');
 assert.equal((await app.inject({method:'POST',url:'/validate',payload:{...bundle,payload:{...empty,knowledge_candidates:[{arbitrary:'untyped'}]}}})).statusCode,400,'Never accept arbitrary candidate JSON');
 assert.equal((await app.inject({method:'POST',url:'/validate',payload:{...bundle,payload:{...empty,provider_effects:[{connection_id:'active native lease'}]}}})).statusCode,400,'Never accept native receipt passthrough');
 const id='338e78c6-40ea-4fc6-9d0d-b867850cd074',effect={id,session_id:id,status:'saved',request_id:id,actor_id:id,idempotency_key:id,input_sha256:'a'.repeat(64),created_at:'2026-12-04T00:00:00.000Z',updated_at:'2026-12-04T00:00:00.000Z',error_code:null,error_status:null,kind:'binding',reply_request_id:null,payload:{thread_id:null,directory_grant_id:id,mode:'managed',single_writer_confirmed:false},response:null};
 const historical=await app.inject({method:'POST',url:'/validate',payload:{...bundle,payload:{...empty,provider_effects:[effect]}}});assert.equal(historical.statusCode,200,historical.body);assert.deepEqual(historical.json().body.payload.provider_effects[0],effect,'Validation must never inject request defaults into original historical payloads');
});
