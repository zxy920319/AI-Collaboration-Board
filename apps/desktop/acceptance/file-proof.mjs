import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {contentHash} from '../../api/dist/local/canonical.js';
/** Inspect only the path returned by the real native chooser; never infer its directory. */
export function verifySelectedExport(file,workspaceId){
 assert.equal(typeof file,'string','No export file was selected');
 const bundle=JSON.parse(readFileSync(file,'utf8'));
 assert.equal(bundle.schema_version,2);
 assert.ok(bundle.payload.projects.length>0,'Expected the fixture projects');
 assert.ok(bundle.payload.projects.every(project=>project.workspace_id===workspaceId),'Export belongs to another workspace');
 for(const entry of bundle.manifest){const rows=bundle.payload[entry.collection];assert.equal(rows.length,entry.count);assert.equal(contentHash(rows),entry.sha256);}
 return {file,bundle};
}
export function observeChooser(choose,record){return async(...args)=>{const file=await choose(...args);record(file,...args);return file;};}
