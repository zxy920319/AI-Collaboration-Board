import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {DatabaseSync} from 'node:sqlite';
import {verifySelectedDirectory} from './directory-proof.mjs';
const scratch=resolve(import.meta.dirname,'../../../.superpowers/sdd/2026-12-09-background-codex-cli/real-client'),root=join(scratch,'installed'),data=join(scratch,'data'),workspace=join(scratch,'workspace');
Object.assign(process.env,{WITCHUP_INSTALL_ROOT:root,WITCHUP_DATA_DIR:data,WITCHUP_AGENT_DIR:join(scratch,'agents'),WITCHUP_SKILL_DIRECTORY:join(scratch,'skill')});
const version=JSON.parse(readFileSync(join(root,'current.json'),'utf8')).version,packageDir=join(root,'versions',version),manifest=JSON.parse(readFileSync(join(packageDir,'package-manifest.json'),'utf8'));
const report={source_commit:manifest.source_commit,candidate:version,checks:[]},save=()=>writeFileSync(join(scratch,'native-dialog-report.json'),JSON.stringify(report,null,2)),passed=name=>{report.checks.push(name);save();console.log(name);};let background,browser;
try{
 const {startBackground}=await import(pathToFileURL(join(packageDir,'apps/desktop/background.mjs')).href);background=await startBackground({dataDirectory:data,initialOpen:false});
 browser=await chromium.launch({executablePath:join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),headless:true});const page=await browser.newPage();await page.goto(background.origin+'/');await page.waitForFunction(()=>typeof window.__acbBackup==='function');
 const reuseSelected=process.argv.includes('--reuse-selected-directory');
 console.log(reuseSelected?'1/4: Rechecking your previously selected fixture directory':'1/4: Native folder picker: choose exactly '+workspace);
 const grant=reuseSelected?JSON.parse(readFileSync(join(scratch,'..','selected-directory-checkpoint.json'),'utf8')):await page.evaluate(async()=>{const csrf=(await(await fetch('/api/v1/auth/csrf')).json()).data.csrf_token;const response=await fetch('/api/v1/local/directories/pick',{method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf,'idempotency-key':crypto.randomUUID()},body:JSON.stringify({purpose:'project',access:'read_write'})});const value=await response.json();if(!response.ok)throw Error(value.error?.code);return value.data;});const database=new DatabaseSync(join(data,'board.sqlite'),{readOnly:true});try{verifySelectedDirectory(database,grant,workspace);}finally{database.close();}report.directory_grant_id=grant.id;report.directory_selection=reuseSelected?'rechecked_previous_actual_user_selection':'actual_user_selection';passed('Actual user-selected native folder granted only the fixture workspace');
 const exported=join(scratch,'manual-workspace.json');console.log('2/4: Native export Save As: '+exported);assert.equal((await page.evaluate(()=>window.__acbExportFile('/workspace/export'))).saved,true);assert.equal(JSON.parse(readFileSync(exported,'utf8')).schema_version,2);passed('Ordinary browser native export chooser saved a real schema2 workspace file');
 const backup=join(scratch,'manual-backup.acb');console.log('3/4: Native backup Save As: '+backup);const created=await page.evaluate(()=>window.__acbBackup({action:'create',password:'isolated fixture backup passphrase'}));assert.equal(created.saved,true);assert.ok(statSync(backup).size>0);passed('Actual native backup chooser created the encrypted fixture backup');
 console.log('4/4: Native restore Open: '+backup);const restored=await page.evaluate(()=>window.__acbBackup({action:'restore',password:'isolated fixture backup passphrase'}));assert.match(restored.folder,/^recovered-[a-f0-9-]{36}$/);assert.ok((await page.evaluate(()=>window.__acbBackup({action:'list'}))).recoveries.some(r=>r.folder===restored.folder));passed('Actual native restore chooser restored an isolated copy without selecting it as the primary workspace');
}catch(error){report.error=error.message;save();throw error;}finally{await browser?.close();await background?.stop();save();}
