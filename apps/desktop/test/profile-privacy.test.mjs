import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {disableProfilePasswordSaving} from '../profile-privacy.mjs';
test('only the app-owned profile preferences disable password saving while preserving unrelated settings',t=>{const prefix=join(tmpdir(),'acb-owned-profile-privacy-'),root=mkdtempSync(prefix);t.after(()=>{assert.ok(resolve(root).startsWith(prefix));rmSync(root,{recursive:true,force:true});});assert.throws(()=>disableProfilePasswordSaving(root),/UNMANAGED_BROWSER_PROFILE/);writeFileSync(join(root,'.acb-data'),'AI-Collaboration-Board local data\n');mkdirSync(join(root,'Default'));writeFileSync(join(root,'Default','Preferences'),JSON.stringify({profile:{name:'Owned application profile'},other:{preserve:true},credentials_enable_service:true}));disableProfilePasswordSaving(root);const saved=JSON.parse(readFileSync(join(root,'Default','Preferences'),'utf8'));assert.equal(saved.credentials_enable_service,false);assert.equal(saved.profile.password_manager_enabled,false);assert.equal(saved.profile.name,'Owned application profile');assert.equal(saved.other.preserve,true);});
