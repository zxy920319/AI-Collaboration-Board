import {mkdir,writeFile} from 'node:fs/promises';import {resolve,join} from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
const packageRoot=resolve(process.argv[2]),workspace=resolve('tmp/native-picker-acceptance-20261207/workspace');await mkdir(workspace,{recursive:true});
const {pickNativeDirectory}=await import(pathToFileURL(join(packageRoot,'apps/api/dist/local/codex/picker.js')));
console.log(JSON.stringify({workspace,phase:'select-own-test-workspace'}));
const selected=await pickNativeDirectory('read_write');assert.equal(selected,workspace);console.log(JSON.stringify({phase:'cancel-second-dialog'}));const cancelled=await pickNativeDirectory('read');assert.equal(cancelled,null);
const report={date:'2026-12-07',actual_native_dialog:true,package_directory:packageRoot,result:'pass',checks:['Windows folder dialog returns exact selected dedicated test workspace','cancelling second Windows folder dialog returns null without a path'],workspace};await writeFile('experiments/dev-32/evidence/native-directory-picker-2026-12-07.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
