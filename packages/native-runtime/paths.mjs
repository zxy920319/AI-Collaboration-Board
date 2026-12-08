import {existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';

/** Use the new name for fresh installs; keep existing owned data in place. */
export function applicationDirectory(env=process.env) {
  const root=env.LOCALAPPDATA??join(homedir(),'.local','share');
  const current=join(root,'witchup'),legacy=join(root,'AI-Collaboration-Board');
  if(existsSync(current)||!existsSync(join(legacy,'data','.acb-data')))return current;
  return legacy;
}
export function dataDirectory(env=process.env) {
  return resolve(env.WITCHUP_DATA_DIR??env.ACB_DATA_DIR??join(applicationDirectory(env),'data'));
}
export function agentDirectory(env=process.env) {
  if(env.WITCHUP_AGENT_DIR!==undefined||env.ACB_AGENT_DIR!==undefined)return resolve(env.WITCHUP_AGENT_DIR??env.ACB_AGENT_DIR);
  const root=env.LOCALAPPDATA??join(homedir(),'.local','share');
  const current=join(root,'witchup','agent'),legacy=join(root,'AI-Collaboration-Board','agent');
  // Profiles can exist independently when business data uses a custom location.
  if(!existsSync(current)&&existsSync(legacy))return resolve(legacy);
  return resolve(join(applicationDirectory(env),'agent'));
}
