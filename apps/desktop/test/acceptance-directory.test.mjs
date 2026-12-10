import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {verifySelectedDirectory} from '../acceptance/directory-proof.mjs';
function fixture(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec('CREATE TABLE directory_grants(id TEXT PRIMARY KEY,canonical_root TEXT,access TEXT,revoked INTEGER)');const workspace=resolve('tmp/acceptance-workspace'),id='019b0000-0000-7000-8000-000000000001';db.prepare('INSERT INTO directory_grants VALUES(?,?,?,0)').run(id,workspace,'read_write');return {db,workspace,grant:{id,display_label:'acceptance-workspace',access:'read_write',revoked:false}};}
test('native acceptance verifies the actual saved grant with the public DTO that omits its private path',t=>{const f=fixture(t);assert.equal(Object.hasOwn(f.grant,'canonical_root'),false);assert.equal(verifySelectedDirectory(f.db,f.grant,f.workspace),f.grant.id);});
test('a matching display label cannot substitute a different actual selected directory',t=>{const f=fixture(t);f.db.prepare('UPDATE directory_grants SET canonical_root=? WHERE id=?').run(resolve('tmp/another/acceptance-workspace'),f.grant.id);assert.throws(()=>verifySelectedDirectory(f.db,f.grant,f.workspace),/fixture workspace/);});
test('missing revoked and read-only saved grants cannot pass the directory acceptance',t=>{const f=fixture(t);for(const edit of [()=>f.db.prepare('UPDATE directory_grants SET revoked=1').run(),()=>f.db.prepare("UPDATE directory_grants SET revoked=0,access='read'").run(),()=>f.db.prepare('DELETE FROM directory_grants').run()]){edit();assert.throws(()=>verifySelectedDirectory(f.db,f.grant,f.workspace),/missing, revoked or not writable/);}});
