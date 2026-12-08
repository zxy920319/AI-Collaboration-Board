import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,writeFileSync,readFileSync,symlinkSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID,createHash} from 'node:crypto';
import '../../../experiments/prepare-scratch.mjs';
import {createNativeToolCache} from '../src/local/native-tool-cache.ts';

const skill=(name:string,text:string)=>Buffer.from(`---\nname: ${name}\ndescription: Static test instructions\n---\n${text}\n`);
const entry=(bytes:Buffer)=>({id:randomUUID(),kind:'skill' as const,version:'1.0',source:'https://example.com/skill',content_sha256:createHash('sha256').update(bytes).digest('hex')});
test('immutable pins isolate projects and versions; runtime contains exactly the selected verified statics',t=>{
 const root=mkdtempSync(join(tmpdir(),'tool-cache-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const cache=createNativeToolCache(root),project=randomUUID(),other=randomUUID(),session=randomUUID(),bytes=skill('source-review','TOKEN_1'),e=entry(bytes);
 assert.equal(cache.inspect(project,e),null);cache.publish(project,e,bytes);assert.equal(cache.inspect(project,e)?.kind,'skill');assert.equal(cache.inspect(other,e),null);
 const first=cache.prepare(project,session,[e]);assert.match(readFileSync(join(first.root,'skills','source-review','SKILL.md'),'utf8'),/TOKEN_1/);
 const changed=skill('source-review','TOKEN_2'),v2={...e,version:'2.0',content_sha256:createHash('sha256').update(changed).digest('hex')};cache.publish(project,v2,changed);
 assert.notEqual(cache.prepare(project,session,[v2]).signature,first.signature);assert.equal(cache.inspect(project,e)?.kind,'skill');
 assert.throws(()=>cache.prepare(project,session,[e,v2]),/TOOL_NAME_CONFLICT/);
 const empty=cache.prepare(project,session,[]);assert.throws(()=>readFileSync(join(empty.root,'skills','source-review','SKILL.md')));assert.deepEqual(empty.mcpConfig,{});
 assert.throws(()=>cache.publish(project,e,changed),/TOOL_CHECKSUM_MISMATCH/);
});
test('modified pins and reparse components are never exposed to the provider',t=>{
 const root=mkdtempSync(join(tmpdir(),'tool-cache-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const cache=createNativeToolCache(root),project=randomUUID(),bytes=skill('guard','SAFE'),e=entry(bytes);
 cache.publish(project,e,bytes);writeFileSync(cache.pinPath(project,e),'tampered');assert.throws(()=>cache.prepare(project,randomUUID(),[e]),/TOOL_CHECKSUM_MISMATCH/);
 const outside=mkdtempSync(join(tmpdir(),'tool-outside-'));t.after(()=>rmSync(outside,{recursive:true,force:true}));
 const alias=join(root,'native-tools','runtime',randomUUID());mkdirSync(join(root,'native-tools','runtime'));symlinkSync(outside,alias,'junction');assert.throws(()=>cache.prepare(alias.split(/[\\/]/).at(-1)!,randomUUID(),[]),/TOOL_CACHE_DENIED/);
});
