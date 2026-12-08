import '../prepare-scratch.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {localFixture} from '../../apps/api/test/local-fixture.ts';
const root=await mkdtemp(resolve('tmp/https-sync-')),cleanup:Array<()=>any>=[],source='https://raw.githubusercontent.com/openai/codex/3d86e43b075adeba2193ec5c22ac92f55afd82e6/codex-rs/skills/src/assets/samples/review-agent/SKILL.md';
// Expected bytes independently fetched through GitHub connector, Git blob
// c694020c1c5de0e8fee4e933f55e0f6b3d055d8a verified before this HTTP path.
const expected='07079efd0dc76f05fade424e5dfb048dce1de2df7626e1a4f56292a4f3f92228',report:any={date:'2026-12-07',source,git_blob:'c694020c1c5de0e8fee4e933f55e0f6b3d055d8a',expected_sha256:expected,scope:'actual owner API + public pinned HTTPS download + static parser + native cache; no model invocation or global installation'};
try{
 const f=await localFixture({after:(fn:any)=>cleanup.push(fn)} as any,Date.now,undefined,{native:{binary:join(root,'unused.exe'),dataDirectory:join(root,'data')}}),p=(await f.write('POST','/projects',{name:'HTTPS static acceptance',key:'HTTPS',default_ticket_type:'general'})).json().data,a=(await f.write('POST','/agents',{name:'HTTPS acceptance'})).json().data,s=(await f.write('POST',`/projects/${p.id}/sessions`,{agent_id:a.id,provider:'codex',binding_mode:'managed',directory_grant_id:null})).json().data;
 const m=(await f.write('PATCH',`/projects/${p.id}/tools`,{entries:[{kind:'skill',name:'Pinned official static sample',version:'0.172.0',source,content_sha256:expected,required:true,purpose:'Read/download validation only; never invoke its instructions',adapters:['codex']}]},`"tools-${p.id}-v0"`)).json().data;
 const sync=await f.write('POST',`/projects/${p.id}/tools/sync`,{session_id:s.id,manifest_revision:m.revision,entry_ids:[m.entries[0].id],authorization:'owner_once'});assert.equal(sync.statusCode,200,sync.body);const result=sync.json().data;assert.equal(result.outcomes[0].install_state,'installed');assert.equal(result.outcomes[0].observed_sha256,expected);assert.equal(result.outcomes[0].readiness,'unknown');report.sync_id=result.id;report.result='pass';
}catch(error){report.result='fail';report.error=error instanceof Error?error.message:'UNKNOWN';process.exitCode=1;}
finally{for(const close of cleanup)await close();assert.ok(root.startsWith(resolve('tmp/https-sync-')));await rm(root,{recursive:true,force:true});await writeFile('experiments/dev-26/evidence/native-sync/https-product.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
