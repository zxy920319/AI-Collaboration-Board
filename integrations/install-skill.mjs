import {createCodexConnectionNative} from '@witchup/native-runtime/codex';
import {agentDirectory} from '@witchup/native-runtime/paths';
import {fileURLToPath} from 'node:url';
import {readFileSync,mkdirSync,lstatSync,writeFileSync,linkSync,unlinkSync,existsSync} from 'node:fs';
import {join,resolve,parse} from 'node:path';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export function installSkill(target,root) {
  if(target==='codex'){const userRoot=resolve(root??homedir()),skillDirectory=join(userRoot,'.agents','skills','witchup-codex');createCodexConnectionNative({profileDirectory:join(agentDirectory(process.env),'codex'),skillDirectory,sourcePath:fileURLToPath(new URL('./codex/witchup/SKILL.md',import.meta.url)),nodeBinary:process.execPath,cliEntry:fileURLToPath(new URL('../apps/cli/dist/main.js',import.meta.url))}).installSkill();return join(skillDirectory,'SKILL.md');}
  const clients={dsh:'DeepSeek Harness',antigravity:'Google Antigravity',claude:'Claude Code'};
  if(!Object.hasOwn(clients,target))throw Error('UNKNOWN_CLIENT');
  if(target!=='dsh'&&!root)throw Error('WORKSPACE_REQUIRED');
  root??=homedir();
  const source=readFileSync(new URL('./dsh/witchup/SKILL.md',import.meta.url),'utf8');
  const body=source;
  const directory=join(resolve(root),target==='claude'?'.claude':'.agents','skills','witchup');
  let current=parse(directory).root;
  for(const segment of directory.slice(current.length).split(/[\\/]/)) {
    current=join(current,segment);
    if(!existsSync(current))mkdirSync(current);
    const stat=lstatSync(current);
    if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('UNSAFE_SKILL_DIRECTORY');
  }
  const file=join(directory,'SKILL.md');
  if(existsSync(file)) {
    if(lstatSync(file).isSymbolicLink()||readFileSync(file,'utf8')!==body)throw Error('EXISTING_SKILL_DIFFERS');
    return file;
  }
  const temporary=join(directory,randomUUID()+'.tmp');
  writeFileSync(temporary,body,{flag:'wx'});
  try {linkSync(temporary,file);} finally {unlinkSync(temporary);}
  return file;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try {
    if(process.argv.length<3||process.argv.length>4)throw Error('USAGE_CLIENT_OPTIONAL_WORKSPACE');
    console.log(JSON.stringify({installed:installSkill(process.argv[2],process.argv[3])}));
  } catch(error) {console.error(error.message);process.exitCode=1;}
}
