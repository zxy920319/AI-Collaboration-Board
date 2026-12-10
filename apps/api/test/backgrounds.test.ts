import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import sharp from 'sharp';
import {localFixture} from './local-fixture.ts';
import {openStore} from '../src/local/store.ts';
import {readFileSync} from 'node:fs';
import {backgroundSchemas} from '../src/local/backgrounds.ts';
const solid={kind:'solid',asset_id:null,color:'#f5f2eb',shade_percent:0,photographer:null,source_url:null};
const photo={kind:'bundled_photo',asset_id:'tekapo',color:null,shade_percent:22,photographer:'Tobias Keller',source_url:'https://unsplash.com/photos/73F4pKoUkM0'};
test('background catalogue runtime schemas match the strict documented contracts',()=>{
 const documented=JSON.parse(readFileSync(new URL('../../../AI-Collaboration-Board-Docs/contracts/openapi.json',import.meta.url),'utf8'));
 const convert=(v:any):any=>Array.isArray(v)?v.map(convert):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='$ref'?'#/components/schemas/'+String(x).slice(0,-1):convert(x)])):v;
 for(const [name,schema]of Object.entries(backgroundSchemas))assert.deepEqual(documented.components.schemas[name],convert(schema),name);
 assert.ok(documented.paths['/projects/{project_id}/background-options'].get);
});
async function fixture(t:any){const f=await localFixture(t),p=(await f.write('POST','/projects',{name:'Persistent background',key:'PHOTOS',default_ticket_type:'general'})).json().data;return {...f,p,path:'/projects/'+p.id};}

test('bounded project catalogue exposes five fixed credited local photographs, four solids and a22percent photo default',async t=>{
 const f=await fixture(t),r=await f.read(f.path+'/background-options');assert.equal(r.statusCode,200,r.body);const options=r.json().data;
 assert.equal(options.photos.length,5);assert.equal(options.colors.length,4);assert.equal(options.default_shade_percent,22);
 assert.deepEqual(options.photos.map((p:any)=>p.id),['tekapo','basong','valley','coast','abstract']);
 for(const p of options.photos){assert.match(p.image_url,/^\/assets\/backgrounds\/[a-z]+-1600\.webp$/);assert.match(p.thumbnail_url,/-480\.webp$/);assert.match(p.source_url,/^https:\/\/unsplash.com\/photos\//);assert.ok(p.photographer);}
 assert.deepEqual((await f.read(f.path)).json().data.background,solid,'reading choices never applies a photo');
 assert.equal((await f.app.inject({url:'/api/v1'+f.path+'/background-options',headers:{host:f.headers.host}})).statusCode,401);
});

test('canonical builtin Apply persists exact shade and credit, supports CAS/key replay and leaves other metadata alone',async t=>{
 const f=await fixture(t),key=randomUUID(),r=await f.write('PATCH',f.path,{background:photo},f.p.etag,key);assert.equal(r.statusCode,200,r.body);const updated=r.json().data;
 assert.deepEqual(updated.background,photo);assert.equal(updated.name,f.p.name);assert.equal(updated.repository,null);
 assert.deepEqual((await f.write('PATCH',f.path,{background:photo},f.p.etag,key)).json().data,updated);
 const stale=await f.write('PATCH',f.path,{background:solid},f.p.etag);assert.equal(stale.statusCode,412,stale.body);
 assert.deepEqual((await f.read(f.path)).json().data.background,photo);
 const first=await f.write('POST','/projects',{name:'Initially selected photo',key:'INITIAL',default_ticket_type:'general',background:photo});assert.equal(first.statusCode,201,first.body);assert.deepEqual(first.json().data.background,photo);
});

test('forged photo credits, unknown/path assets and invalid kinds/colors/shade reject without changing applied state',async t=>{
 const f=await fixture(t);
 const invalid=[{...photo,asset_id:'../../outside'},{...photo,photographer:'Wrong author'},{...photo,source_url:'https://example.invalid/forged'},{...photo,color:'#fff000'},
  {...solid,asset_id:'tekapo'},{...solid,photographer:'Invented credit'},{...solid,source_url:'https://example.invalid'},{...solid,color:'url(https://example.invalid)'},{...photo,shade_percent:-1},{...photo,shade_percent:66},{...photo,shade_percent:1.5}];
 for(const background of invalid){const r=await f.write('PATCH',f.path,{background},f.p.etag);assert.ok([400,422].includes(r.statusCode),r.body);}
 assert.deepEqual((await f.read(f.path)).json().data.background,solid);
 for(const shade of [0,65]){const current=(await f.read(f.path)).json().data,r=await f.write('PATCH',f.path,{background:{...photo,shade_percent:shade}},current.etag);assert.equal(r.statusCode,200,r.body);assert.equal(r.json().data.background.shade_percent,shade);}
});

test('local photos reference validated immutable attachments in exactly the same project',async t=>{
 const f=await fixture(t),other=(await f.write('POST','/projects',{name:'Other project',key:'OTHER',default_ticket_type:'general'})).json().data;
 const bytes=await sharp({create:{width:8,height:6,channels:3,background:{r:20,g:60,b:90}}}).png().toBuffer();
 async function upload(id:string){const r=await f.app.inject({method:'POST',url:'/api/v1/projects/'+id+'/attachments',headers:{...f.headers,'content-type':'image/png','idempotency-key':randomUUID()},payload:bytes});assert.equal(r.statusCode,201,r.body);return r.json().data;}
 const owned=await upload(f.p.id),foreign=await upload(other.id),background={kind:'local_photo',asset_id:owned.id,color:null,shade_percent:22,photographer:null,source_url:null};
 const r=await f.write('PATCH',f.path,{background},f.p.etag);assert.equal(r.statusCode,200,r.body);assert.deepEqual(r.json().data.background,background);
 for(const id of [foreign.id,randomUUID()]){const current=(await f.read(f.path)).json().data,failed=await f.write('PATCH',f.path,{background:{...background,asset_id:id}},current.etag);assert.equal(failed.statusCode,404,failed.body);}
 const current=(await f.read(f.path)).json().data,forged=await f.write('PATCH',f.path,{background:{...background,photographer:'Pretend Unsplash author'}},current.etag);assert.equal(forged.statusCode,422,forged.body);
 assert.deepEqual((await f.read('/projects/'+other.id)).json().data.background,solid);assert.deepEqual((await f.read(f.path)).json().data.background,background);
});

test('ordinary animated attachments remain supported but moving images cannot become a background',async t=>{
 const f=await fixture(t),first=await sharp({create:{width:3,height:2,channels:3,background:'blue'}}).png().toBuffer(),second=await sharp({create:{width:3,height:2,channels:3,background:'red'}}).png().toBuffer(),bytes=await sharp([first,second],{join:{animated:true}}).webp().toBuffer();
 const upload=await f.app.inject({method:'POST',url:'/api/v1'+f.path+'/attachments',headers:{...f.headers,'content-type':'image/webp','idempotency-key':randomUUID()},payload:bytes});assert.equal(upload.statusCode,201,upload.body);assert.ok(upload.json().data.frames>1);
 const result=await f.write('PATCH',f.path,{background:{kind:'local_photo',asset_id:upload.json().data.id,color:null,shade_percent:22,photographer:null,source_url:null}},f.p.etag);assert.equal(result.statusCode,422,result.body);assert.equal(result.json().error.code,'IMAGE_ANIMATION_UNSUPPORTED');assert.deepEqual((await f.read(f.path)).json().data.background,solid);
});

test('cosmetic photographic Apply never changes canonical task context, progress or provider effects',async t=>{
 const f=await fixture(t);let i=(await f.read(f.path+'/instruction')).json().data;i=(await f.write('PATCH',f.path+'/instruction',{body:'Current requirements'},i.etag)).json().data;await f.write('POST',f.path+'/instruction/publish',{change_note:'v1'},i.etag);
 const task=(await f.write('POST',f.path+'/tickets',{title:'Original work',type:'general',definition:{description:'Work',scope:[],out_of_scope:[],acceptance:[{id:'AC',text:'Proof',required:true}],spec_ids:[],depends_on_ids:[],resource_scopes:[]},completion_gate:'work_completed',priority:'P2'})).json().data;
 const before=(await f.read('/tickets/'+task.id)).json().data,context=(await f.read('/tickets/'+task.id+'/context')).json().data,p=(await f.read(f.path)).json().data;
 const applied=await f.write('PATCH',f.path,{background:photo},p.etag);assert.equal(applied.statusCode,200,applied.body);
 assert.deepEqual((await f.read('/tickets/'+task.id)).json().data,before);assert.deepEqual((await f.read('/tickets/'+task.id+'/context')).json().data,context);assert.equal(f.store.db.prepare('SELECT count(*) n FROM provider_effects').get()!.n,0);
});

test('SQLite reopen retains applied photo and project separation without changing old migration checksums',async t=>{
 const f=await fixture(t),r=await f.write('PATCH',f.path,{background:photo},f.p.etag);assert.equal(r.statusCode,200,r.body);
 const prefix=join(tmpdir(),'acb-background-store-'),root=await mkdtemp(prefix);t.after(async()=>{assert.ok(root.startsWith(prefix));await rm(root,{recursive:true,force:true});});const file=join(root,'board.sqlite'),before=f.store.db.prepare('SELECT * FROM schema_migrations').all();f.store.db.prepare('VACUUM INTO ?').run(file);
 const reopened=openStore(file);try{const saved=reopened.db.prepare('SELECT background FROM projects WHERE id=?').get(f.p.id)!;assert.deepEqual(JSON.parse(String(saved.background)),photo);assert.deepEqual(reopened.db.prepare('SELECT * FROM schema_migrations').all(),before);}finally{reopened.close();}
});

test('catalogue respects project reads and planners can update backgrounds while archived projects remain protected',async t=>{
 const f=await fixture(t),other=(await f.write('POST','/projects',{name:'Other project',key:'FOREIGN',default_ticket_type:'general'})).json().data,agent=(await f.write('POST','/agents',{name:'Reader'})).json().data;
 const token=(await f.write('POST','/agents/'+agent.id+'/tokens',{project_grants:[{project_id:f.p.id,scopes:['read','plan:write']}]})).json().data;
 const session=(await f.write('POST',f.path+'/sessions',{agent_id:agent.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data,credential=(await f.write('POST','/sessions/'+session.id+'/credentials',{token_id:token.id})).json().data;
 const headers={...f.headers,authorization:'Bearer '+credential.token_secret};
 assert.equal((await f.app.inject({url:'/api/v1'+f.path+'/background-options',headers})).statusCode,200);
 assert.equal((await f.app.inject({url:'/api/v1/projects/'+other.id+'/background-options',headers})).statusCode,404);
 const denied=await f.app.inject({method:'PATCH',url:'/api/v1'+f.path,headers:{...headers,'idempotency-key':randomUUID(),'if-match':f.p.etag,'x-planning-reason':'User requested background'},payload:{background:photo}});assert.equal(denied.statusCode,200,denied.body);
 const current=(await f.read(f.path)).json().data,archived=await f.write('PATCH',f.path,{archived:true},current.etag);assert.equal(archived.statusCode,200,archived.body);
 const blocked=await f.write('PATCH',f.path,{background:photo},archived.json().data.etag);assert.equal(blocked.statusCode,409,blocked.body);assert.deepEqual((await f.read(f.path)).json().data.background,photo);
});
