import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {contentHash} from '../../api/dist/local/canonical.js';
import {verifySelectedExport} from '../acceptance/file-proof.mjs';
function fixture(t){const root=mkdtempSync(join(tmpdir(),'witchup-chosen-file-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const chosen=join(root,'actual selected folder'),expected=join(root,'fixture');mkdirSync(chosen);mkdirSync(expected);const payload={projects:[{id:'p',workspace_id:'owned-workspace'}],sessions:[]},bundle={schema_version:2,payload,manifest:Object.entries(payload).map(([collection,rows])=>({collection,count:rows.length,sha256:contentHash(rows)}))},file=join(chosen,'chosen by operator.json');writeFileSync(file,JSON.stringify(bundle));return {file,expected,bundle};}
test('native acceptance reads the file actually selected with any filename or directory',t=>{const f=fixture(t),proof=verifySelectedExport(f.file,'owned-workspace',f.expected);assert.equal(proof.file,f.file);assert.equal(proof.bundle.schema_version,2);});

test('export proof rejects another workspace',t=>{const f=fixture(t);assert.throws(()=>verifySelectedExport(f.file,'other-workspace'),/another workspace/);});
test('export proof rejects modified payload hashes',t=>{const f=fixture(t);f.bundle.payload.sessions.push({id:'changed'});writeFileSync(f.file,JSON.stringify(f.bundle));assert.throws(()=>verifySelectedExport(f.file,'owned-workspace'));});
test('chooser observation preserves arguments, cancellation and actual selection',async()=>{const {observeChooser}=await import('../acceptance/file-proof.mjs');const calls=[];const choose=observeChooser(async(...args)=>{calls.push(args);return args[0]==='cancel'?null:'C:/chosen/backup.acb';},(...args)=>calls.push(args));assert.equal(await choose('cancel','default.acb'),null);assert.equal(await choose('create','default.acb'),'C:/chosen/backup.acb');assert.deepEqual(calls,[['cancel','default.acb'],[null,'cancel','default.acb'],['create','default.acb'],['C:/chosen/backup.acb','create','default.acb']]);});
