import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {exportCompletedFixture,exportNativeFixture,definition} from './export-fixture.ts';
import {localFixture} from './local-fixture.ts';
import {contentHash} from '../src/local/canonical.ts';
const manifest=(b:any)=>{b.manifest=Object.entries(b.payload).map(([collection,rows]:[string,any])=>({collection,count:rows.length,sha256:contentHash(rows)}));return b;};
async function refuses(t:any,target:any,bundle:any,changes:[string,(b:any)=>void][]){for(const [name,mutate]of changes)await t.test(name,async()=>{const bad=structuredClone(bundle);mutate(bad);const r=await target.write('POST','/workspace/import/preview',manifest(bad));assert.equal(r.statusCode,422,r.body);assert.equal(target.store.db.prepare('SELECT count(*) n FROM projects').get().n,0);});}

test('preflight verifies complete document and tool publication series and exact imported source summary',async t=>{
 const f=await exportCompletedFixture(t),target=await localFixture(t);let spec=(await f.read('/specs/'+f.spec.id)).json().data;spec=await f.create('PATCH','/specs/'+f.spec.id,{body:'Second source publication'},spec.etag);await f.create('POST','/specs/'+spec.id+'/publish',{change_note:'Second'},spec.etag);
 let instruction=(await f.read('/projects/'+f.other.id+'/instruction')).json().data;for(const body of ['Unreferenced first publication','Second other publication']){instruction=await f.create('PATCH','/projects/'+f.other.id+'/instruction',{body},instruction.etag);await f.create('POST','/projects/'+f.other.id+'/instruction/publish',{change_note:'Source history'},instruction.etag);instruction=(await f.read('/projects/'+f.other.id+'/instruction')).json().data;}
 const tools=(await f.read('/projects/'+f.other.id+'/tools')).json().data;await f.create('PATCH','/projects/'+f.other.id+'/tools',{entries:[{kind:'skill',name:'Other historical tool',version:'1.0.0',source:'https://example.invalid/tool',content_sha256:'a'.repeat(64),required:false,purpose:'Metadata only',adapters:['codex']}]},tools.etag);
 const bundle=(await f.read('/workspace/export')).json().data;await refuses(t,target,bundle,[
  ['missing earlier Spec revision',(b:any)=>{b.payload.spec_revisions=b.payload.spec_revisions.filter((r:any)=>r.document_id!==f.spec.id||r.revision!==1);} ],
  ['missing earlier Instruction revision',(b:any)=>{b.payload.instruction_revisions=b.payload.instruction_revisions.filter((r:any)=>r.document_id!==f.other.id||r.revision!==1);} ],
  ['missing tool revision zero',(b:any)=>{b.payload.tool_manifest_revisions=b.payload.tool_manifest_revisions.filter((r:any)=>r.project_id!==f.other.id||r.revision!==0);} ],
  ['imported source summary differs from original',(b:any)=>{b.payload.specs.find((s:any)=>s.id===f.spec.id).import_source.sha256='b'.repeat(64);} ],
 ]);
});

test('preflight rejects missing or invented derived projections rather than counting silently discarded rows',async t=>{
 const f=await exportCompletedFixture(t),target=await localFixture(t),project=(await f.read(f.base)).json().data;await f.create('PATCH',f.base,{repository:{canonical_url:'https://example.invalid/source.git',integration_branch:'main'}},project.etag);const bundle=(await f.read('/workspace/export')).json().data;
 await refuses(t,target,bundle,['artifacts','tool_readiness','assignment_history','repositories'].flatMap(name=>[[name+' missing',(b:any)=>{b.payload[name]=[];}],[name+' duplicated',(b:any)=>{b.payload[name].push(structuredClone(b.payload[name][0]));}]] as [string,(b:any)=>void][]));
});

test('preflight checks storage uniqueness for context identities, imported originals and tool-sync records',async t=>{
 const f=await exportCompletedFixture(t),target=await localFixture(t);let candidate=await f.create('POST',f.base+'/knowledge-candidates',{retro_id:f.retro.id,retro_revision:2,proposal_key:'another-original',title:'Another separate improvement',body:'Independent original evidence',future_use:'Preserve logical action key',applicability:{module:'Export',change_type:'Recovery',version:'Current'},evidence:['Owned source'],assumptions:[],suggested_classification:'improvement',change_type:'add',replaces:[]});candidate=await f.create('POST','/knowledge-candidates/'+candidate.id+'/review',{decision:'approve',classification:'improvement',target:null,receipt:'Explicit other approval'},candidate.etag);await f.create('POST','/retrospectives/'+f.retro.id+'/actions',{candidate_id:candidate.id,action_key:'other-action',parent_ticket_id:f.parent.id,node_id:f.node.id,title:'Second exact action',type:'general',definition,priority:'P2',completion_gate:'work_completed'},candidate.etag);const bundle=(await f.read('/workspace/export')).json().data;await refuses(t,target,bundle,[
  ['same context ticket/hash with different ID',(b:any)=>{b.payload.contexts.push({...b.payload.contexts[0],id:randomUUID()});}],
  ['two originals for one Spec',(b:any)=>{b.payload.spec_import_sources.push({...b.payload.spec_import_sources[0],id:randomUUID()});}],
  ['duplicate tool sync identity',(b:any)=>{b.payload.tool_syncs.push(structuredClone(b.payload.tool_syncs[0]));}],
  ['different actions share one retrospective action key',(b:any)=>{b.payload.retro_actions[1].action_key=b.payload.retro_actions[0].action_key;}],
 ]);
});

test('accepted provider reply transport retains its unknown delivery observation across inactive recovery',async t=>{
 const f=await exportNativeFixture(t),target=await localFixture(t),first=(await f.read('/workspace/export')).json().data,row=f.store.db.prepare("SELECT id,record FROM provider_effects WHERE kind LIKE 'reply:%'").get()!,record=JSON.parse(String(row.record)),binding=first.payload.turn_bindings.find((b:any)=>b.session_id===record.session_id&&b.turn_id===record.payload.expected_turn_id),delivery=first.payload.deliveries.find((d:any)=>d.id===row.id),wrapped={ticket_id:binding.ticket_id,expected_assignment_epoch:binding.assignment_epoch,snapshot_id:binding.snapshot_id,expected_thread_id:record.payload.expected_thread_id,expected_turn_id:record.payload.expected_turn_id,reply:record.payload};record.status='accepted';record.error_code=null;record.error_status=null;record.response={...delivery,status:'unknown',failure_code:'DELIVERY_UNKNOWN',retry_policy:'reconcile_first',command_sha256:contentHash(wrapped)};f.store.db.prepare("UPDATE provider_effects SET status='accepted',record=? WHERE id=?").run(JSON.stringify(record),String(row.id));const bundle=(await f.read('/workspace/export')).json().data,preview=await target.write('POST','/workspace/import/preview',bundle);assert.equal(preview.statusCode,200,preview.body);const applied=await target.write('POST','/workspace/import/apply',{preview_hash:preview.json().data.preview_hash,import_bundle:bundle});assert.equal(applied.statusCode,200,applied.body);const observed=(await target.read('/deliveries/'+String(row.id))).json().data;assert.equal(observed.status,'unknown');assert.equal(observed.retry_policy,'reconcile_first');assert.equal(target.store.db.prepare('SELECT count(*) n FROM provider_effects').get()!.n,0);
});

test('preflight verifies source references and authorizations inside past retrospective and candidate revisions',async t=>{
 const f=await exportCompletedFixture(t),target=await localFixture(t);const foreignTicket=await f.create('POST','/projects/'+f.other.id+'/tickets',{title:'Foreign task',type:'general',definition,completion_gate:'work_completed',priority:'P2'});let i=(await f.read('/projects/'+f.other.id+'/instruction')).json().data;i=await f.create('PATCH','/projects/'+f.other.id+'/instruction',{body:'Other owner instruction'},i.etag);await f.create('POST','/projects/'+f.other.id+'/instruction/publish',{change_note:'Other publication'},i.etag);const foreignDecision=await f.create('POST','/tickets/'+foreignTicket.id+'/decisions',{body:'Other project authorization',session_id:null,expected_assignment_epoch:foreignTicket.assignment_epoch},foreignTicket.etag),standalone=await f.create('POST',f.base+'/retrospectives',{scope:'board',ticket_id:null,node_id:null,title:'Independent local report',body:'Scope proof',source_ids:[f.child.id],user_instruction:'Explicit source instruction'}),bundle=(await f.read('/workspace/export')).json().data;
 await refuses(t,target,bundle,[
  ['current retrospective authorizes from foreign project',(b:any)=>{const r=b.payload.retrospectives.find((r:any)=>r.id===standalone.id),v=b.payload.retrospective_revisions.find((v:any)=>v.retro_id===r.id&&v.revision===r.revision);r.authorization_decision_id=foreignDecision.id;v.record.authorization_decision_id=foreignDecision.id;}],
  ['current source IDs disagree with typed sources',(b:any)=>{const r=b.payload.retrospectives.find((r:any)=>r.id===standalone.id),v=b.payload.retrospective_revisions.find((v:any)=>v.retro_id===r.id&&v.revision===r.revision);r.sources=[];v.record.sources=[];}],
  ['past retrospective source points outside project',(b:any)=>{const v=b.payload.retrospective_revisions.find((v:any)=>v.retro_id===f.retro.id&&v.revision===1);v.record.source_ids=[foreignTicket.id];v.record.sources=[{id:foreignTicket.id,kind:'ticket',version:foreignTicket.etag}];}],
  ['past candidate has an unknown provenance author',(b:any)=>{b.payload.candidate_revisions.find((v:any)=>v.revision===1).record.provenance.actor_id=randomUUID();}],
 ]);
});

test('preflight requires complete, matching send and reply delivery observations',async t=>{
 const f=await exportNativeFixture(t),target=await localFixture(t),bundle=(await f.read('/workspace/export')).json().data;await refuses(t,target,bundle,[
  ['send delivery missing',(b:any)=>{b.payload.deliveries=b.payload.deliveries.filter((d:any)=>d.id!==f.effectId);}],
  ['original request key differs',(b:any)=>{b.payload.deliveries.find((d:any)=>d.id===f.effectId).idempotency_key=randomUUID();}],
  ['command digest differs',(b:any)=>{b.payload.deliveries.find((d:any)=>d.id===f.effectId).command_sha256='b'.repeat(64);}],
  ['delivery status contradicts effect',(b:any)=>{b.payload.deliveries.find((d:any)=>d.id===f.effectId).status='accepted';}],
  ['delivery assigned to a binding effect',(b:any)=>{b.payload.deliveries.find((d:any)=>d.id===f.effectId).id=b.payload.provider_effects.find((e:any)=>e.kind==='binding').id;}],
 ]);
});
