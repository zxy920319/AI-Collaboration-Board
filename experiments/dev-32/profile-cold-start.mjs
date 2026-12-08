// Isolated diagnostics; never opens the user's default trial data directory.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
const packageRoot=resolve(process.argv[2]);
const evidence=resolve('experiments/dev-32/evidence/independent-closeout');
await mkdir(evidence,{recursive:true});
const fixtureRecord=join(evidence,'cold-fixture.json');
let fixture;
try {fixture=JSON.parse(await readFile(fixtureRecord,'utf8'));}
catch(error) {
  if(error.code!=='ENOENT')throw error;
  const driver=(await readFile('experiments/dev-32/verify-installed-scale.mjs','utf8')).split('\n').slice(0,22).join('\n');
  const source=driver+'\nawait writeFile('+JSON.stringify(fixtureRecord)+',JSON.stringify({root,dataDirectory,fixture:metrics.fixture}));\n}finally{store?.close();await workbench?.context.close().catch(()=>{});await runtime?.stop();}\n';
  const script=resolve('tmp/cold-start-seed.mjs');await writeFile(script,source);
  const seeded=spawnSync(process.execPath,[script,packageRoot,evidence],{stdio:'inherit',windowsHide:true});
  assert.equal(seeded.status,0,'isolated synthetic fixture seed');
  fixture=JSON.parse(await readFile(fixtureRecord,'utf8'));
}
assert.ok(resolve(fixture.root).startsWith(resolve('tmp/activity-scale-')));
assert.equal(fixture.fixture.tickets,100000);assert.equal(fixture.fixture.nodes,20000);
const {startRuntime,openWorkbench,prepareWorkbench}=await import(pathToFileURL(join(packageRoot,'apps/desktop/runtime.mjs')));
const {startDesktopSession}=await import(pathToFileURL(join(packageRoot,'apps/desktop/upgrade-recovery.mjs')));
const parallel=process.argv.includes('--parallel');
const compilerProfile=process.argv.includes('--compilers'),compilerPath=join(evidence,'compiler-profile.json');
const {secureDataDirectory}=await import(pathToFileURL(join(packageRoot,'apps/api/dist/local/secrets.js')));
const serverPath=join(packageRoot,'apps/api/dist/server.js'),profilePath=join(evidence,'cold-phases.jsonl');
await writeFile(profilePath,'');
let source=await readFile(serverPath,'utf8');
source=source.replace(/from (['"])(\.[^'"]+)\1/g,(_,quote,specifier)=>'from '+JSON.stringify(pathToFileURL(resolve(dirname(serverPath),specifier)).href));
source=source.replaceAll('import.meta.dirname',JSON.stringify(dirname(serverPath)));
if(compilerProfile){
 const setup=`const profileCompilerTotals={validator_factory_ms:0,serializer_factory_ms:0,validator_ms:0,serializer_ms:0,validator_count:0,serializer_count:0};const timeCompiler=(kind,factory)=>(...args)=>{let started=performance.now();const compiler=factory(...args);profileCompilerTotals[kind+'_factory_ms']+=performance.now()-started;return options=>{started=performance.now();try{return compiler(options);}finally{profileCompilerTotals[kind+'_ms']+=performance.now()-started;profileCompilerTotals[kind+'_count']++;}};};app.setSchemaController({compilersFactory:{buildValidator:timeCompiler('validator',profileRequire('@fastify/ajv-compiler')()),buildSerializer:timeCompiler('serializer',profileRequire('@fastify/fast-json-stringify-compiler')())}});`;
 source=source.replace('const backupControl = createBackupControl(store, config.dataDirectory);',setup+'\nconst backupControl = createBackupControl(store, config.dataDirectory);');
 source=source.replace('await app.listen({ host: config.host, port: config.port });','await app.listen({ host: config.host, port: config.port });\nprofileWrite('+JSON.stringify(compilerPath)+',JSON.stringify(profileCompilerTotals));');
 source="import {createRequire as profileCreateRequire} from 'node:module';import {writeFileSync as profileWrite} from 'node:fs';const profileRequire=profileCreateRequire("+JSON.stringify(join(packageRoot,'package.json'))+");\n"+source;
}
source="import {appendFileSync as profileAppend} from 'node:fs';\nconst profileStart=performance.now();let profilePrevious=profileStart;const mark=phase=>{const now=performance.now();profileAppend("+JSON.stringify(profilePath)+",JSON.stringify({phase,elapsed_ms:now-profileStart,phase_ms:now-profilePrevious})+'\\n');profilePrevious=now;};\n"+source;
const boundaries=[
 ['const config = readConfig(process.env);','module_loaded'],
 ['secureDataDirectory(config.dataDirectory);','data_acl'],
 ['await cleanupInterruptedBackups(config.dataDirectory);','cleanup'],
 ["const pepperPath = join(config.dataDirectory, 'secrets', 'token-pepper.dpapi');",'vault'],
 ["if (process.connected)\n        process.send?.({ channel: 'acb-startup', phase: 'ready' });",'preflight'],
 ["const store = openStore(join(config.dataDirectory, 'board.sqlite'));",'open_store'],
 ['const backupControl = createBackupControl(store, config.dataDirectory);','app_and_backup'],
 ["await app.listen({ host: config.host, port: config.port });",'listen']
];
for(const [needle,label] of boundaries){assert.ok(source.includes(needle),'profile boundary '+label);source=source.replace(needle,needle+'\nmark('+JSON.stringify(label)+');');}
const serverEntry=resolve('tmp/cold-profile-server.mjs');await writeFile(serverEntry,source);
let runtime,workbench;
const started=performance.now();
try {
 secureDataDirectory(fixture.dataDirectory);const outerAcl=performance.now()-started;
 let ready;
 const start=async()=>{runtime=await startRuntime({dataDirectory:fixture.dataDirectory,serverEntry,startupTimeoutMs:120000});ready=performance.now();return runtime;};
 const browserOptions={dataDirectory:fixture.dataDirectory,profileDirectory:join(fixture.root,'cold-profile-browser'),headless:true};
 if(parallel){const session=await startDesktopSession({dataDirectory:fixture.dataDirectory,start,prepare:()=>prepareWorkbench(browserOptions),open:(runtime,options)=>openWorkbench(runtime,{...browserOptions,prepared:options.prepared}),manage:async()=>{throw Error('UNEXPECTED_RECOVERY');}});workbench=session.workbench;}
 else {await start();workbench=await openWorkbench(runtime,browserOptions);}
 await workbench.page.locator('.project-card').first().waitFor();
 const report={package_directory:packageRoot,parallel,fixture:fixture.fixture,outer_acl_ms:outerAcl,runtime_ms:ready-started,browser_home_after_ready_ms:performance.now()-ready,total_ms:performance.now()-started,phases:(await readFile(profilePath,'utf8')).trim().split('\n').map(line=>JSON.parse(line)),...(compilerProfile?{compiler_totals:JSON.parse(await readFile(compilerPath,'utf8'))}:{}),scope:'host diagnostic, not reference VM acceptance'};
 await writeFile(join(evidence,parallel?'cold-profile-parallel.json':'cold-profile.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await workbench?.context.close().catch(()=>{});await runtime?.stop();}
