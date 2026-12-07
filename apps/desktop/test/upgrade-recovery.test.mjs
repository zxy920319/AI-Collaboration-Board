import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {secureDataDirectory,SecretVault} from '../../api/dist/local/secrets.js';
import {upgradePointFixture,pointKey} from '../../api/test/upgrade-point-fixture.ts';
import {withUpgradePointManager} from '../../api/dist/local/upgrade-points.js';
import {startDesktopSession,manageUpgradeRecovery,decodeUpgradeChoice,resolveReadyRecovery,listReadyRecoveries,readUpgradeBackupKey,upgradeRecoveryMessage} from '../upgrade-recovery.mjs';

const point={id:'12345678-1234-4234-8234-123456789abc',location:'active',etag:'"owned-generation"',from_version:26,to_version:27,byte_length:100,modified_at:'2026-12-06T00:00:00.000Z'};
async function rootFixture(t){const root=await mkdtemp(join(tmpdir(),'acb-owned-recovery-ui-'));secureDataDirectory(root);t.after(async()=>{assert.equal(dirname(resolve(root)),resolve(tmpdir()));await rm(root,{recursive:true,force:true});});return root;}
async function ready(root){const folder='recovered-'+randomUUID(),directory=join(root,folder);secureDataDirectory(directory);await writeFile(join(directory,'board.sqlite'),'Owned fake DB (startup validates it separately)');await writeFile(join(directory,'recovery-report.json'),JSON.stringify({format_version:1,backup_id:randomUUID(),restored_at:'2026-12-06T00:00:00.000Z',runtime:'inactive',requires_reauthentication:true,drafts_auto_replayed:false,source_database:{schema_version:26},restored_database:{schema_version:27}}));return {folder,directory};}

test('clean desktop startup never opens recovery management and failed window open stops only its own runtime',async()=>{
 let menus=0,stops=0;const runtime={stop:async()=>{stops++;}},workbench={};
 const result=await startDesktopSession({dataDirectory:'owned',start:async()=>runtime,open:async()=>workbench,manage:async()=>{menus++;}});assert.equal(result.runtime,runtime);assert.equal(result.workbench,workbench);assert.equal(menus,0);
 await assert.rejects(startDesktopSession({dataDirectory:'owned',start:async()=>runtime,open:async()=>{throw Error('OWNED_WINDOW_FAILURE');},manage:async()=>{menus++;}}),/OWNED_WINDOW_FAILURE/);assert.equal(stops,1);assert.equal(menus,0);
});

test('window failure remains the reported cause even when owned-runtime cleanup also fails',async()=>{
 await assert.rejects(startDesktopSession({dataDirectory:'owned',start:async()=>({stop:async()=>{throw Error('OWNED_CLEANUP_FAILURE');}}),open:async()=>{throw Error('OWNED_WINDOW_FAILURE');}}),/OWNED_WINDOW_FAILURE/);
});

test('startup cap enters native management and retries only after explicit archive then retry and session release',async()=>{
 const actions=[{action:'archive',index:0},{action:'retry'}],calls=[];let active=false,starts=0;
 const manager={list:async()=>({points:[point],total:1,offset:0,has_more:false,warnings:[]}),archive:async value=>{calls.push(value);return {archived:true};}};
 const manage=input=>manageUpgradeRecovery(input,{withManager:async(_root,options,run)=>{active=true;try{return await run(manager);}finally{active=false;}},choose:async()=>actions.shift(),notify:async()=>{},progress:async(_kind,run)=>run(),recoveredList:async()=>[],readKey:async()=>{throw Error('MUST_NOT_READ_KEY');}});
 const result=await startDesktopSession({dataDirectory:'owned',start:async()=>{assert.equal(active,false);if(++starts===1)throw Error('UPGRADE_RETENTION_LIMIT');return {stop:async()=>{}};},open:async()=>({}),manage});
 assert.equal(result.cancelled,false);assert.equal(starts,2);assert.deepEqual(calls,[{id:point.id,location:point.location,etag:point.etag}]);
});

test('cancel never retries startup and unknown failure never enters management',async()=>{
 let starts=0,menus=0;const cancelled=await startDesktopSession({dataDirectory:'owned',start:async()=>{starts++;throw Error('UPGRADE_RETENTION_LIMIT');},open:async()=>{throw Error('MUST_NOT_OPEN');},manage:async()=>{menus++;return {action:'cancel'};}});
 assert.equal(cancelled.cancelled,true);assert.equal(starts,1);assert.equal(menus,1);
 await assert.rejects(startDesktopSession({dataDirectory:'owned',start:async()=>{throw Error('UNRELATED_ERROR');},open:async()=>{},manage:async()=>{menus++;}}),/UNRELATED_ERROR/);assert.equal(menus,1);
});

test('known source validation failures offer explicit recovery without retrying startup',async()=>{
 for(const code of ['BACKUP_GRAPH_INVALID','BACKUP_GRAPH_LIMIT','BACKUP_CHECKSUM_MISMATCH','BACKUP_IMAGE_INVALID','BACKUP_SCHEMA_UNSUPPORTED','BACKUP_SOURCE_CHANGED','UPGRADE_IDENTITY_REQUIRED','UPGRADE_IDENTITY_CHANGED']){
  let menus=0;const result=await startDesktopSession({dataDirectory:'owned',start:async()=>{throw Error(code);},open:async()=>{throw Error('MUST_NOT_OPEN');},manage:async()=>{menus++;return {action:'cancel'};}});
  assert.equal(result.cancelled,true,code);assert.equal(menus,1,code);
 }
});

test('damaged active area leaves independently valid archive reachable with visible warning while damaged root refuses',async t=>{
 const f=await upgradePointFixture(t);await f.point();
 await withUpgradePointManager(f.root,{backupKey:()=>pointKey},async manager=>{await manager.archive((({id,location,etag})=>({id,location,etag}))((await manager.list()).points[0]));});
 await writeFile(join(f.root,'upgrade-points','.acb-data'),'Malformed area marker');let choices=0;
 const result=await startDesktopSession({dataDirectory:f.root,start:async()=>{throw Error('UPGRADE_RECOVERY_AREA_INVALID');},open:async()=>{throw Error('MUST_NOT_OPEN');},manage:input=>manageUpgradeRecovery(input,{readKey:()=>{throw Error('MUST_NOT_READ_KEY');},choose:async catalogue=>{
  choices++;assert.equal(catalogue.points.length,1);assert.equal(catalogue.points[0].location,'archived');assert.ok(catalogue.warnings.length);assert.match(catalogue.message,/部分/);assert.match(catalogue.message,/could not be listed/);return {action:'cancel'};
 }})});
 assert.equal(result.cancelled,true);assert.equal(choices,1);assert.equal(await readFile(join(f.root,'upgrade-points','.acb-data'),'utf8'),'Malformed area marker');
 await writeFile(join(f.root,'.acb-data'),'Malformed root marker');await assert.rejects(manageUpgradeRecovery({dataDirectory:f.root,reason:'UPGRADE_RECOVERY_AREA_INVALID'},{choose:async()=>{throw Error('MUST_NOT_CHOOSE');}}),/UPGRADE_RECOVERY_AREA_INVALID/);
});

test('recover action keeps the menu open; opening a ready copy requires a separate explicit selection',async t=>{
 const root=await rootFixture(t),copy=await ready(root),actions=[{action:'restore',index:0},{action:'open_recovered',index:0}],operations=[];
 const outcome=await manageUpgradeRecovery({dataDirectory:root,reason:'BACKUP_SCHEMA_MISMATCH'},{withManager:async(_root,_options,run)=>run({list:async()=>({points:[point],total:1,offset:0,has_more:false,warnings:[]}),restore:async chosen=>{operations.push(chosen);return {folder:copy.folder,draft_policy:'database_only_original_drafts_unchanged'};}}),choose:async()=>actions.shift(),notify:async()=>{},progress:async(_kind,run)=>run()});
 assert.deepEqual(outcome,{action:'open_recovered',folder:copy.folder});assert.equal(operations.length,1);
 const directories=[];let attempts=0,profile;
 const session=await startDesktopSession({dataDirectory:root,start:async value=>{directories.push(value.dataDirectory);if(++attempts===1)throw Error('UPGRADE_RETENTION_LIMIT');return {stop:async()=>{}};},open:async(_runtime,options)=>{profile=options.profileDirectory;return {};},manage:async()=>outcome});
 assert.equal(session.dataDirectory,copy.directory);assert.deepEqual(directories,[root,copy.directory]);assert.deepEqual((await listReadyRecoveries(root)).map(r=>r.folder),[copy.folder]);
 assert.equal(dirname(profile),dirname(root));
});

test('native choices cannot supply paths extra fields invalid indices or implicit recovery',()=>{
 for(const value of [null,{action:'archive',index:-1},{action:'restore',index:1},{action:'restore',index:0,file:'C:\\private'},{action:'retry',extra:true},{action:'open_recovered',index:0},{action:'unknown'}])assert.throws(()=>decodeUpgradeChoice(value,{points:[point],has_more:false,offset:0},[]),/INVALID_UPGRADE_POINT_OPERATION/);
 assert.deepEqual(decodeUpgradeChoice({action:'cancel'},{points:[],offset:0,has_more:false},[]),{action:'cancel'});
});

test('ready copy resolution rejects traversal unmarked directories and malformed reports',async t=>{
 const root=await rootFixture(t),copy=await ready(root);assert.equal(await resolveReadyRecovery(root,copy.folder),copy.directory);
 await assert.rejects(resolveReadyRecovery(root,'../outside'),/INVALID_UPGRADE_POINT_OPERATION/);
 await writeFile(join(copy.directory,'recovery-report.json'),'{}');await assert.rejects(resolveReadyRecovery(root,copy.folder),/UPGRADE_RECOVERED_COPY_INVALID/);assert.equal((await listReadyRecoveries(root)).length,0);
});

test('missing original upgrade key does not create a replacement secret directory',async t=>{
 const root=await rootFixture(t),before=await readdir(root);await assert.rejects(readUpgradeBackupKey(root),/UPGRADE_POINT_KEY_MISSING/);assert.deepEqual(await readdir(root),before);
});

test('existing upgrade key is read without rewriting its DPAPI file',{skip:process.platform!=='win32'},async t=>{
 const root=await rootFixture(t),vault=new SecretVault(root),key='a'.repeat(64);vault.getOrCreate('upgrade-backup-key',()=>key);const file=join(root,'secrets','upgrade-backup-key.dpapi'),before=await readFile(file);
 assert.equal(await readUpgradeBackupKey(root),key);assert.deepEqual(await readFile(file),before);
});

test('native recovery feedback is bilingual and never echoes private paths or arbitrary secret-bearing errors',()=>{
 const message=upgradeRecoveryMessage(Error('UPGRADE_POINT_KEY_MISSING'));assert.match(message,/密钥/);assert.match(message,/key/);
 const unknown=upgradeRecoveryMessage(Error('C:\\private\\real-secret'));assert.equal(unknown.includes('real-secret'),false);assert.match(unknown,/保留/);
});

test('native recovery PowerShell fragments parse without opening a window',{skip:process.platform!=='win32'},async()=>{
 const source=await readFile(new URL('../upgrade-recovery-dialog.mjs',import.meta.url),'utf8'),parts=[...source.matchAll(/String\.raw`([\s\S]*?)`/g)].map(m=>m[1]);assert.ok(parts.length>=4);
 const parser="$ErrorActionPreference='Stop';[Console]::InputEncoding=[Text.UTF8Encoding]::new($false);$taskTokens=$null;$taskErrors=$null;[void][Management.Automation.Language.Parser]::ParseInput([Console]::In.ReadToEnd(),[ref]$taskTokens,[ref]$taskErrors);if($taskErrors.Count){$taskErrors | ForEach-Object {$_.Message};exit 1};'PS_PARSE_PASS'";
 for(const script of parts)assert.match(execFileSync(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',parser],{input:script,encoding:'utf8',windowsHide:true,timeout:10000}),/PS_PARSE_PASS/);
});
