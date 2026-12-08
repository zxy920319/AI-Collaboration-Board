import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {publishBridge} from '../src/local/bridge-file.ts';

test('bridge replacement survives older cleanup and current cleanup removes discovery',t=>{
  const root=mkdtempSync(join(tmpdir(),'acb-bridge-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const older=publishBridge(root,'http://127.0.0.1:1234');
  const newer=publishBridge(root,'http://127.0.0.1:2345');
  older();
  assert.equal(JSON.parse(readFileSync(join(root,'bridge.json'),'utf8')).origin,'http://127.0.0.1:2345');
  newer();
  assert.equal(existsSync(join(root,'bridge.json')),false);
});
