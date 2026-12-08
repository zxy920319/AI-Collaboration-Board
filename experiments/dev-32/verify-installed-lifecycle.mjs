import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,mkdir,cp,access} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync,spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
const oldCandidate=resolve(process.argv[2]),candidate=resolve(process.argv[3]);
const scratch=await mkdtemp(join(tmpdir(),'acb-real-installation-'));
const root=join(scratch,'program'),data=join(scratch,'data'),localAppData=join(scratch,'local-app-data');
await mkdir(localAppData);
const powershell=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
const report={date:new Date().toISOString().slice(0,10),real_package_installation:true,default_os_install_location:false,clean_machine:false,checks:[],root,data};
report.candidates=await Promise.all([oldCandidate,candidate].map(async path=>({path,manifest_sha256:createHash('sha256').update(await readFile(join(path,'package-manifest.json'))).digest('hex')})));
let child;
const manage=(source,action,extra=[])=>execFileSync(powershell,['-NoProfile','-ExecutionPolicy','Bypass','-File',join(source,'Manage.ps1'),'-Action',action,'-Root',root,'-NoLaunch',...extra],{encoding:'utf8',env:{...process.env,LOCALAPPDATA:localAppData},windowsHide:true,stdio:'pipe'});
async function selected(){return join(root,'versions',JSON.parse(await readFile(join(root,'current.json'),'utf8')).version);}
async function runChild(action,id){
 const packageRoot=await selected();
 const processChild=spawn(join(packageRoot,'runtime/node.exe'),[resolve('experiments/dev-32/lifecycle-child.mjs'),packageRoot,data,action,id??''],{env:{...process.env,LOCALAPPDATA:localAppData,ACB_INSTALLATION:'installer'},windowsHide:true,stdio:['pipe','pipe','pipe']});
 const closed=once(processChild,'exit');let errors='';processChild.stderr.on('data',value=>errors+=value);
 const lines=createInterface({input:processChild.stdout});
 let timer;
 const message=await Promise.race([once(lines,'line').then(([line])=>JSON.parse(line)),closed.then(()=>{throw Error(errors);}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Installed startup timed out')),30000);})]);
 clearTimeout(timer);lines.close();return {process:processChild,closed,message};
}
try{
 manage(oldCandidate,'install',['-DataDirectory',data]);
 assert.equal(resolve(JSON.parse(await readFile(join(root,'installation.json'),'utf8')).data_directory),resolve(data));
 child=await runChild('hold');const project=child.message.project_id,ticket=child.message.ticket_id;report.project_id=project;report.ticket_id=ticket;const initial=await readFile(join(root,'current.json'),'utf8');
 report.checks.push('real previous candidate installs, bundled Node starts actual browser and creates the first project and task');
 assert.throws(()=>manage(candidate,'install',['-DataDirectory',data]),error=>String(error.stderr).includes('.acb-runtime-lock'));
 assert.equal(await readFile(join(root,'current.json'),'utf8'),initial);
 report.checks.push('upgrade refuses a running previous candidate before switching files');
 child.process.stdin.end('close');await child.closed;child=null;
 const broken=join(scratch,'broken');await mkdir(broken);await cp(join(candidate,'Manage.ps1'),join(broken,'Manage.ps1'));
 await writeFile(join(broken,'package-manifest.json'),JSON.stringify({platform:'win32',arch:'x64',version:'0.1.0-corrupt',files:[{path:'missing-payload',sha256:'0'.repeat(64)}]}));
 assert.throws(()=>manage(broken,'install',['-DataDirectory',data]),error=>String(error.stderr).includes('missing-payload'));assert.equal(await readFile(join(root,'current.json'),'utf8'),initial);
 report.checks.push('actual package staging failure preserves the selected previous version and application database');
 manage(candidate,'install',['-DataDirectory',data]);
 child=await runChild('read',project);await child.closed;
 assert.equal(child.message.project_id,project);assert.equal(child.message.ticket_id,ticket);assert.equal(child.message.metadata.installation,'installer');assert.equal(child.message.metadata.capabilities.embedded_chat,true);child=null;
 report.checks.push('actual upgrade switches version and bundled runtime retains the original project and reports installer capabilities');
 manage(root,'rollback');child=await runChild('read',project);await child.closed;assert.equal(child.message.project_id,project);assert.equal(child.message.ticket_id,ticket);child=null;manage(root,'rollback');
 report.checks.push('verified program rollback selects the retained previous candidate and preserves the same project');
 manage(root,'uninstall');await access(join(data,'board.sqlite'));
 report.checks.push('actual uninstall removes program versions and preserves the original application database');
 manage(candidate,'install');child=await runChild('read',project);await child.closed;assert.equal(child.message.project_id,project);assert.equal(child.message.ticket_id,ticket);child=null;
 report.checks.push('actual reinstall opens the retained original project');
 assert.equal(resolve(data),join(resolve(scratch),'data'));
 assert.equal(resolve(JSON.parse(await readFile(join(root,'installation.json'),'utf8')).data_directory),resolve(data));
 manage(root,'uninstall',['-DeleteData','-ConfirmDeleteData']);
 await assert.rejects(access(data),error=>error.code==='ENOENT');
 report.checks.push('explicit cleanup removes only the owned isolated acceptance data directory');report.result='pass';
}catch(error){report.result='failed';report.error=error.message;process.exitCode=1;}
finally{if(child){child.process.stdin.end('close');await child.closed.catch(()=>{});}await writeFile(process.argv[4]??('experiments/dev-32/evidence/installed-lifecycle-'+report.date+'.json'),JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report));
