import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localFixture} from './local-fixture.ts';
import {contentHash} from '../src/local/canonical.ts';

test('WU-015 schema-2 fixture restores exact attachment bytes in isolated SQLite',async t=>{
  const bundle=JSON.parse(readFileSync(new URL('../../../api/compat/recovery.json',import.meta.url),'utf8'));
  const hash=contentHash(bundle);
  assert.equal(hash,'3d11e15833319a642b06769de76c8607751d0531ef85a1833a085b9dbf6a36c0');
  const target=await localFixture(t);
  const preview=await target.write('POST','/workspace/import/preview',bundle);
  assert.equal(preview.statusCode,200,preview.body);
  assert.equal(preview.json().data.preview_hash,hash);
  assert.equal(preview.json().data.object_count,15);
  const restored=await target.write('POST','/workspace/import/apply',{preview_hash:hash,import_bundle:bundle});
  assert.equal(restored.statusCode,200,restored.body);
  const image=await target.read('/attachments/'+bundle.payload.attachments[0].id);
  assert.equal(image.statusCode,200);
  assert.deepEqual(image.rawPayload,Buffer.from(bundle.payload.attachment_blobs[0].content_base64,'base64'));
});
