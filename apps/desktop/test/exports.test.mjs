import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {saveNativeExport} from '../export-file.mjs';
test('native export saves exact bounded content only after explicit location selection; cancelling writes nothing',async t=>{
 const root=mkdtempSync(join(tmpdir(),'acb-export-file-'));t.after(()=>{assert.ok(root.startsWith(join(tmpdir(),'acb-export-file-')));rmSync(root,{recursive:true,force:true});});const file=join(root,'chosen.json'),bytes=Buffer.from('{"original":true}');const cancelled=await saveNativeExport(bytes,'workspace.json',async()=>null);assert.equal(cancelled.saved,false);assert.equal(existsSync(file),false);const saved=await saveNativeExport(bytes,'workspace.json',async()=>file);assert.equal(saved.saved,true);assert.deepEqual(readFileSync(file),bytes);writeFileSync(file,'prior export');await assert.rejects(saveNativeExport(Buffer.alloc(10*1024*1024+1),'workspace.json',async()=>file),/PAYLOAD_TOO_LARGE/);assert.equal(readFileSync(file,'utf8'),'prior export');
});
