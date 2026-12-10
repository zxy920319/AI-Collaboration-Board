import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {DatabaseSync} from 'node:sqlite';
import {verifySelectedDirectory} from './directory-proof.mjs';
import {verifySelectedExport,observeChooser} from './file-proof.mjs';
const scratch=resolve(import.meta.dirname,'../../../.superpowers/sdd/2026-12-09-background-codex-cli/real-client'),root=join(scratch,'installed'),data=join(scratch,'data'),workspace=join(scratch,'workspace');
Object.assign(process.env,{WITCHUP_INSTALL_ROOT:root,WITCHUP_DATA_DIR:data,WITCHUP_AGENT_DIR:join(scratch,'agents'),WITCHUP_SKILL_DIRECTORY:join(scratch,'skill')});
const version=JSON.parse(readFileSync(join(root,'current.json'),'utf8')).version,packageDir=join(root,'versions',version),manifest=JSON.parse(readFileSync(join(packageDir,'package-manifest.json'),'utf8'));
const report={source_commit:manifest.source_commit,candidate:version,checks:[]},save=()=>writeFileSync(join(scratch,'native-dialog-report.json'),JSON.stringify(report,null,2)),passed=name=>{report.checks.push(name);save();console.log(name);};let background,browser;
try{
 const {startBackground}=await import(pathToFileURL(join(packageDir,'apps/desktop/background.mjs')).href);
 const {attachNativeBrowser}=await import(pathToFileURL(join(packageDir,'apps/desktop/native-browser.mjs')).href);
 const {chooseNativeExport}=await import(pathToFileURL(join(packageDir,'apps/desktop/export-file.mjs')).href);
 const {chooseNativeBackup}=await import(pathToFileURL(join(packageDir,'apps/desktop/backup.mjs')).href);
 const selections={};
 background=await startBackground({dataDirectory:data,initialOpen:false,bindNative:(runtime,options)=>attachNativeBrowser(runtime,{...options,chooseExportFile:observeChooser(chooseNativeExport,file=>{selections.export=file;}),chooseBackupFile:observeChooser(chooseNativeBackup,(file,action)=>{selections[action]=file;})})});
 browser=await chromium.launch({executablePath:join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),headless:true});const page=await browser.newPage();await page.goto(background.origin+'/');await page.waitForFunction(()=>typeof window.__acbBackup==='function');
 const reuseSelected=process.argv.includes('--reuse-selected-directory');
 console.log(reuseSelected?'1/4: Rechecking your previously selected fixture directory':'1/4: Native folder picker: choose exactly '+workspace);
 const grant=reuseSelected?JSON.parse(readFileSync(join(scratch,'..','selected-directory-checkpoint.json'),'utf8')):await page.evaluate(async()=>{const csrf=(await(await fetch('/api/v1/auth/csrf')).json()).data.csrf_token;const response=await fetch('/api/v1/local/directories/pick',{method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf,'idempotency-key':crypto.randomUUID()},body:JSON.stringify({purpose:'project',access:'read_write'})});const value=await response.json();if(!response.ok)throw Error(value.error?.code);return value.data;});const database=new DatabaseSync(join(data,'board.sqlite'),{readOnly:true});try{verifySelectedDirectory(database,grant,workspace);}finally{database.close();}report.directory_grant_id=grant.id;report.directory_selection=reuseSelected?'rechecked_previous_actual_user_selection':'actual_user_selection';passed('Actual user-selected native folder granted only the fixture workspace');
 const db=new DatabaseSync(join(data,'board.sqlite'),{readOnly:true});let workspaceId;try{workspaceId=db.prepare('SELECT workspace_id FROM local_identity WHERE singleton=1').get().workspace_id;}finally{db.close();}
 if(process.argv.includes('--reuse-selected-export')){selections.export=JSON.parse(readFileSync(join(scratch,'selected-export-checkpoint.json'),'utf8')).file;console.log('2/4: Rechecking your actual saved export: '+selections.export);}else{console.log('2/4: Native export Save As: choose any location');assert.equal((await page.evaluate(()=>window.__acbExportFile('/workspace/export'))).saved,true);}
 verifySelectedExport(selections.export,workspaceId);report.export_file=selections.export;passed('Actual native export selection contains the fixture workspace with matching collection hashes');
 console.log('3/4: Native backup Save As: choose a new .acb file');const created=await page.evaluate(()=>window.__acbBackup({action:'create',password:'isolated fixture backup passphrase'}));assert.equal(created.saved,true);assert.ok(statSync(selections.create).size>0);report.backup_file=selections.create;passed('Actual native backup chooser created the encrypted fixture backup');
 console.log('4/4: Native restore Open: '+selections.create);const restored=await page.evaluate(()=>window.__acbBackup({action:'restore',password:'isolated fixture backup passphrase'}));assert.equal(resolve(selections.restore),resolve(selections.create));assert.match(restored.folder,/^recovered-[a-f0-9-]{36}$/);assert.ok((await page.evaluate(()=>window.__acbBackup({action:'list'}))).recoveries.some(r=>r.folder===restored.folder));report.recovered_folder=restored.folder;passed('Actual native restore chooser restored an isolated copy without selecting it as the primary workspace');
}catch(error){report.error=error.message;save();throw error;}finally{await browser?.close();await background?.stop();save();}
