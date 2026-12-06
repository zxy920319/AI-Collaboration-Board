import {spawn,execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,writeFile,readFile,lstat} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';

const repository=resolve(import.meta.dirname,'../..'),args=process.argv.slice(2);
const mode=args[0],requested=args[1]??'HEAD',dependencyMode=args[2]??'offline';
if(!['prebuild-probe','full'].includes(mode)||! /^(?:HEAD|[a-f0-9]{7,40})$/.test(requested)||!['offline','network'].includes(dependencyMode))throw Error('Use prebuild-probe|full HEAD|commit [offline|network]');
const revision=execFileSync('git',['rev-parse','--verify',requested+'^{commit}'],{cwd:repository,encoding:'utf8'}).trim();
const temporary=join(repository,'tmp');await mkdir(temporary,{recursive:true});
if((await lstat(temporary)).isSymbolicLink())throw Error('UNSAFE_TEST_ROOT');
const root=await mkdtemp(join(temporary,'clean-source-')),checkout=join(root,'checkout'),archive=join(root,'source.tar');
await mkdir(checkout);
execFileSync('git',['archive','--format=tar','--output',archive,revision],{cwd:repository});
execFileSync('python',['-c',"import sys,tarfile; t=tarfile.open(sys.argv[1]); t.extractall(sys.argv[2],filter='data'); t.close()",archive,checkout],{cwd:repository});
const before={api_dist:existsSync(join(checkout,'apps/api/dist')),web_dist:existsSync(join(checkout,'apps/web/dist')),node_modules:existsSync(join(checkout,'node_modules'))};
if(Object.values(before).some(Boolean))throw Error('SOURCE_FIXTURE_IS_NOT_CLEAN');
const evidenceDirectory=join(repository,'experiments/dev-17/evidence');await mkdir(evidenceDirectory,{recursive:true});
const report={date:'2026-12-06',mode,revision,scope:'Clean tracked source with locked development dependencies; not clean-machine or installed-product acceptance',before,dependency_method:'npm ci --ignore-scripts '+(dependencyMode==='offline'?'--offline ':'')+'--no-audit --no-fund',lock_sha256:createHash('sha256').update(await readFile(join(checkout,'package-lock.json'))).digest('hex'),checkout,steps:[],result:'running'};
async function run(command,label){
 const log=join(root,label+'.log'),chunks=[];
 const child=process.platform==='win32'?spawn(process.env.ComSpec??'cmd.exe',['/d','/s','/c',command],{cwd:checkout,windowsHide:true,stdio:['ignore','pipe','pipe']}):spawn('/bin/sh',['-c',command],{cwd:checkout,stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',v=>chunks.push(v));child.stderr.on('data',v=>chunks.push(v));
 const code=await new Promise((done,fail)=>{child.once('error',fail);child.once('close',code=>done(code));});
 const output=Buffer.concat(chunks).toString('utf8');await writeFile(log,output);
 const step={command,exit_code:code,log};report.steps.push(step);console.log(JSON.stringify({event:'CLEAN_SOURCE_STEP',...step}));return {code,output};
}
const install=await run(report.dependency_method,'dependencies');
if(install.code!==0){report.result='dependency_install_failed';process.exitCode=1;}
else{
 if(existsSync(join(checkout,'apps/api/dist'))||existsSync(join(checkout,'apps/web/dist')))throw Error('DEPENDENCY_INSTALL_BUILT_SOURCE');
 const command=mode==='prebuild-probe'?'npm run test -w @collaboration/desktop':'npm run check';
 const checked=await run(command,mode==='prebuild-probe'?'prebuild-failure':'full-check');
 report.result=mode==='prebuild-probe'?(checked.code!==0&&checked.output.includes('ERR_MODULE_NOT_FOUND')?'expected_missing_compiled_dependency':'unexpected_probe_result'):(checked.code===0?'passed':'failed');
 if(!['passed','expected_missing_compiled_dependency'].includes(report.result))process.exitCode=1;
}
await writeFile(join(evidenceDirectory,'clean-source-'+mode+'.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({event:'CLEAN_SOURCE_RESULT',mode,revision,result:report.result,checkout}));
// Keep owned fixtures/logs for inspection. Never remove the original checkout or its dist.
