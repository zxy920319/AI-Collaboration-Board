import assert from 'node:assert/strict';
import {resolve} from 'node:path';
// The public DirectoryGrant DTO deliberately excludes the real path.
// This owned acceptance fixture verifies the saved grant in its private store.
export function verifySelectedDirectory(database,grant,expectedRoot){
 assert.ok(grant&&typeof grant.id==='string','Invalid directory grant response');
 assert.equal(grant.access,'read_write');assert.equal(grant.revoked,false);
 const saved=database.prepare('SELECT canonical_root,access,revoked FROM directory_grants WHERE id=?').get(grant.id);
 assert.ok(saved&&saved.access==='read_write'&&saved.revoked===0,'Selected fixture grant is missing, revoked or not writable');
 assert.equal(typeof saved.canonical_root,'string','Selected fixture directory has no saved path');
 const normalize=path=>{const value=resolve(path);return process.platform==='win32'?value.toLowerCase():value;};
 assert.equal(normalize(saved.canonical_root),normalize(expectedRoot),'Selected directory must be the fixture workspace');
 return grant.id;
}
