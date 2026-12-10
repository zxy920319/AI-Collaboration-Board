import {join,resolve} from 'node:path';
import {createCodexConnectionNative} from '@witchup/native-runtime/codex';
const [action,installationRoot]=process.argv.slice(2);
if(!['refresh','remove'].includes(action)||!installationRoot)throw Error('INVALID_ARGUMENTS');
const native=createCodexConnectionNative({profileDirectory:join(process.env.LOCALAPPDATA,'witchup','agents','codex'),skillDirectory:process.env.WITCHUP_SKILL_DIRECTORY??join(process.env.USERPROFILE,'.agents','skills','witchup-codex'),sourcePath:resolve(import.meta.dirname,'../../integrations/codex/witchup/SKILL.md'),nodeBinary:process.execPath,cliEntry:resolve(import.meta.dirname,'../cli/dist/main.js'),cliLauncher:join(installationRoot,'CLI.ps1')});
// Never create a grant or modify user-edited/foreign integration during package management.
if(action==='refresh')native.refreshSkill();else native.removeSkill();
