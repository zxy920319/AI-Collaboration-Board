import {cp,mkdir,readFile,writeFile,readdir,lstat,access,rename} from 'node:fs/promises';
import {resolve,join,relative,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const repository=resolve(import.meta.dirname,'../../..');
const runtime=resolve(process.argv[2]??'');
if(!process.argv[2])throw Error('Provide the extracted official Windows x64 Node distribution directory.');
const nodeVersion=execFileSync(join(runtime,'node.exe'),['--version'],{encoding:'utf8',windowsHide:true}).trim();
if(!/^v(?:24|26)\./.test(nodeVersion))throw Error('Unsupported runtime version');
const runtimePlatform=execFileSync(join(runtime,'node.exe'),['-p',"process.platform+' '+process.arch"],{encoding:'utf8',windowsHide:true}).trim();
if(runtimePlatform!=='win32 x64')throw Error('This candidate requires a Windows x64 runtime');
await access(join(runtime,'LICENSE'));
execFileSync(process.env.ComSpec??'cmd.exe',['/d','/s','/c','npm run build'],{cwd:repository,stdio:'inherit'});
const head=execFileSync('git',['rev-parse','HEAD'],{cwd:repository,encoding:'utf8'}).trim();
const dirty=execFileSync('git',['status','--porcelain','--untracked-files=normal'],{cwd:repository,encoding:'utf8'}).trim().length>0;
if(dirty)throw Error('Package builds require a committed clean checkpoint');
const rootPackage=JSON.parse(await readFile(join(repository,'package.json'),'utf8'));
const lockBytes=await readFile(join(repository,'package-lock.json'));
const lock=JSON.parse(lockBytes);
const version=rootPackage.version+'-candidate.'+head.slice(0,7)+(dirty?'.dirty':'');
const stage=join(repository,'dist','packages','.building-'+randomUUID());
await mkdir(stage,{recursive:true});
// Only distribution inputs enter staging. Private data and development output stay outside it.
for(const name of ['package.json','package-lock.json','LICENSE','THIRD_PARTY_NOTICES.md'])await cp(join(repository,name),join(stage,name));
for(const name of ['windows-user-guide.zh-CN.md','windows-user-guide.en.md'])await cp(join(repository,'docs',name),join(stage,'docs',name));
for(const name of ['apps/cli/package.json','apps/cli/dist','integrations','docs/external-agent-login.zh-CN.md','apps/api/package.json','apps/api/dist','apps/web/package.json','apps/web/dist','apps/desktop/package.json','packages/contracts/package.json'])await cp(join(repository,name),join(stage,name),{recursive:true});
await cp(join(repository,'packages/native-runtime'),join(stage,'node_modules/@witchup/native-runtime'),{recursive:true});
for(const name of await readdir(join(repository,'apps/desktop')))if(name.endsWith('.mjs')||name==='tray.ps1')await cp(join(repository,'apps/desktop',name),join(stage,'apps/desktop',name));
for(const name of ['fonts','backgrounds','icons'])await cp(join(repository,'prototypes/collaboration-hifi/assets',name),join(stage,'prototypes/collaboration-hifi/assets',name),{recursive:true});
await mkdir(join(stage,'runtime'));
for(const name of ['node.exe','LICENSE'])await cp(join(runtime,name),join(stage,'runtime',name));
const dependencies=[];
for(const [path,entry]of Object.entries(lock.packages)){
 if(!path.startsWith('node_modules/')||entry.dev||entry.link)continue;
 const source=join(repository,path);
 try{await access(source);}catch{if(entry.optional)continue;throw Error('Missing production dependency '+path);}
 const info=await lstat(source);if(info.isSymbolicLink())throw Error('Unexpected dependency link '+path);
 const metadata=JSON.parse(await readFile(join(source,'package.json'),'utf8'));
 const target=join(stage,path);await mkdir(dirname(target),{recursive:true});
 await cp(source,target,{recursive:true,filter:file=>file===source||!relative(source,file).split(/[\\/]/).includes('node_modules')});
 dependencies.push({path,name:metadata.name,version:metadata.version,license:metadata.license??null,integrity:entry.integrity??null});
}
const codexBinary=join(stage,'node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe');
await access(codexBinary);
const codexVersion=execFileSync(codexBinary,['--version'],{encoding:'utf8',windowsHide:true,timeout:15000}).trim();
if(codexVersion!=='codex-cli 0.172.0')throw Error('Packaged native provider must match the pinned supported version');
await writeFile(join(stage,'DEPENDENCIES.json'),JSON.stringify(dependencies,null,2)+'\n');
await writeFile(join(stage,'Start.cmd'),'@echo off\r\nsetlocal\r\ncd /d "%~dp0"\r\nset "DATABASE_URL="\r\nset "HOST=127.0.0.1"\r\nset "PORT=0"\r\nset "WITCHUP_CODEX_BINARY="\r\nset "ACB_CODEX_BINARY="\r\nset "WITCHUP_INSTALLATION="\r\nset "ACB_INSTALLATION="\r\n"%~dp0runtime\\node.exe" "%~dp0apps\\desktop\\launch.mjs"\r\nif errorlevel 1 pause\r\n');
for(const name of ['Install.cmd','MCP-Login.cmd','Manage.ps1','Launch.cmd','Rollback.cmd','Uninstall.cmd','Uninstall-And-Delete-Data.cmd','CLI.ps1','Startup.ps1'])await cp(join(import.meta.dirname,name),join(stage,name));
await writeFile(join(stage,'PACKAGE.md'),'# Windows x64 candidate\n\nRun Install.cmd to install for the current Windows user and open the workbench. Use Launch.cmd in the installed directory to open it again. Start.cmd runs this extracted candidate directly. Node is bundled. Microsoft Edge or Google Chrome must be installed.\n\nUser guides: docs/windows-user-guide.zh-CN.md and docs/windows-user-guide.en.md.\n\nUninstall-And-Delete-Data.cmd offers a separate confirmation to permanently remove the selected owned business data directory. Sibling browser profiles and caches are retained. Uninstall.cmd removes application files and preserves application data in %LOCALAPPDATA%/witchup/data (or the retained existing data directory). Close the workbench before package management. Upgrades keep previous version directories. Rollback.cmd verifies and selects the previous program version. It preserves current application data. A newer database may need its matching program version or an isolated recovery copy. Data migrations use the existing application backup/recovery flow.\n\nThis candidate is unsigned. Acceptance results are recorded separately for each exact candidate; inspect the matching evidence before release. Source and file hashes are recorded in package-manifest.json. A dirty source revision is explicitly marked and requires the recorded source file hashes to identify the build.\n');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function inventory(root,prefix=''){
 const files=[];
 for(const name of (await readdir(join(root,prefix))).sort()){
  const path=join(prefix,name),info=await lstat(join(root,path));
  if(info.isSymbolicLink())throw Error('Package links are forbidden');
  if(info.isDirectory())files.push(...await inventory(root,path));
  else files.push({path:path.replaceAll('\\','/'),bytes:info.size,sha256:hash(await readFile(join(root,path)))});
 }
 return files;
}
const source=[],removedSourceFiles=[];
const sourceRoots=['apps','packages','AI-Collaboration-Board-Docs','package.json','package-lock.json','tsconfig.base.json','PRODUCT.md','DESIGN.md','LICENSE','THIRD_PARTY_NOTICES.md','docs/windows-user-guide.zh-CN.md','docs/windows-user-guide.en.md'];
for(const path of execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard','--',...sourceRoots],{cwd:repository,encoding:'utf8'}).split('\0').filter(Boolean)){
 let bytes;
 try{bytes=await readFile(join(repository,path));}catch(error){if(error.code==='ENOENT'){removedSourceFiles.push(path);continue;}throw error;}
 source.push({path,sha256:hash(bytes)});
 const target=join(stage,'source-snapshot',path);await mkdir(dirname(target),{recursive:true});await writeFile(target,bytes);
}
// Preserve exact source bytes as well as a readable patch, including canonical API contracts.
await mkdir(join(stage,'source-changes'));
const sourcePatch=execFileSync('git',['diff','--binary','HEAD','--',...sourceRoots],{cwd:repository,maxBuffer:20*1024*1024});
await writeFile(join(stage,'source-changes','tracked.patch'),sourcePatch);
await writeFile(join(stage,'SOURCE.md'),'Source repository: https://github.com/zxy920319/AI-Collaboration-Board\nBase commit: '+head+'\nWorking tree modified: '+dirty+'\nCheck out that base commit, overlay source-snapshot preserving exact file bytes, and remove only the removed_source_files listed in package-manifest.json. The snapshot includes added sources and canonical API contracts. Verify resulting source files against package-manifest.json. A readable tracked-file patch is retained in source-changes/tracked.patch.\n');
await writeFile(join(stage,'package-manifest.json'),JSON.stringify({version,platform:'win32',arch:'x64',node:nodeVersion,codex:codexVersion,source_commit:head,source_dirty:dirty,lock_sha256:hash(lockBytes),source_files:source,removed_source_files:removedSourceFiles,files:await inventory(stage)},null,2)+'\n');
const destination=join(repository,'dist/packages',version+'-'+randomUUID().slice(0,8));
await rename(stage,destination);
console.log(destination);
