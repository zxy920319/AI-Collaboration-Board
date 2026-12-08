import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {useProfile} from '../src/profile.ts';
import type {commandFixture} from './command-fixture.ts';
type Fixture=Awaited<ReturnType<typeof commandFixture>>;
export async function participant(f:Fixture,profile:string) {
  const agent=(await f.write('POST','/agents',{name:profile})).json().data;
  const session=(await f.write('POST','/projects/'+f.project.id+'/sessions',{agent_id:agent.id,provider:'external',binding_mode:'managed',directory_grant_id:null})).json().data;
  const parent=(await f.write('POST','/agents/'+agent.id+'/tokens',{project_grants:[{project_id:f.project.id,scopes:['read','claim','execution:start','execution:report','execution:complete']}]})).json().data;
  const credential=(await f.write('POST','/sessions/'+session.id+'/credentials',{token_id:parent.id})).json().data;
  await useProfile(f.options,profile,credential.token_secret);
  async function cmd(...args:string[]) {
    const result=await promisify(execFile)(process.env.ACB_TEST_NODE??process.execPath,[process.env.ACB_TEST_CLI_ENTRY??'src/main.ts','--profile',profile,...args],{cwd:new URL('..',import.meta.url),env:{...process.env,LOCALAPPDATA:f.root,WITCHUP_DATA_DIR:f.root,WITCHUP_AGENT_DIR:f.options.directory}});
    if(result.stdout.includes(credential.token_secret)||result.stderr.includes(credential.token_secret))throw Error('SECRET_LEAK');
    return JSON.parse(result.stdout);
  }
  return {agent,session,parent,credential,cmd};
}
