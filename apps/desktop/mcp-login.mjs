import {DatabaseSync} from 'node:sqlite';
import {createInterface} from 'node:readline/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join} from 'node:path';
import {readConfig} from '../api/dist/config.js';
import {createNativeToolCache} from '../api/dist/local/native-tool-cache.js';
import {authorizeMcp} from '../api/dist/local/mcp-oauth.js';
import {mcpCredentialScope,saveMcpCredential} from '../api/dist/local/mcp-credential.js';
import {SecretVault} from '../api/dist/local/secrets.js';

const terminal=createInterface({input:process.stdin,output:process.stdout});
let db;
try{
  const root=readConfig(process.env).dataDirectory;
  db=new DatabaseSync(join(root,'board.sqlite'),{readOnly:true});
  const cache=createNativeToolCache(root);
  function choices(){
    const rows=db.prepare(`SELECT s.id,s.record,p.id AS project,p.tool_manifest,p.tool_manifest_revision AS rev
      FROM collaboration_sessions s JOIN projects p ON p.id=s.project_id JOIN agents a ON a.id=s.agent_id
      JOIN local_identity i ON i.workspace_id=p.workspace_id
      WHERE s.active=1 AND p.archived=0 AND a.disabled=0 ORDER BY p.id,s.id`).all();
    const out=[];
    for(const row of rows){
      const session=JSON.parse(row.record);
      if(session.provider!=='codex'||session.binding_mode!=='managed')continue;
      for(const pin of JSON.parse(row.tool_manifest)){
        if(pin.kind!=='mcp'||!pin.adapters.includes('codex'))continue;
        const artifact=cache.inspect(row.project,pin);
        if(artifact?.auth!=='oauth')continue;
        out.push({label:[row.project,row.id,artifact.name,artifact.url].join('  '),url:artifact.url,
          key:mcpCredentialScope(row.project,row.id,row.rev,pin.id,pin.content_sha256,artifact.url)});
      }
    }
    return out;
  }
  const available=choices();
  if(!available.length)throw Error('First sync an OAuth MCP tool for a managed Codex session.');
  available.forEach((v,i)=>console.log((i+1)+'. '+v.label));
  const choice=available[Number(await terminal.question('Select resource and session number: '))-1];
  if(!choice)throw Error('Invalid selection.');
  const vault=new SecretVault(root);
  const action=await terminal.question('Type login or revoke: ');
  if(action==='revoke')vault.set('mcp-'+choice.key,'{}');
  else if(action==='login'){
    const authorizationEndpoint=await terminal.question('Provider authorization endpoint (HTTPS): ');
    const tokenEndpoint=await terminal.question('Provider token endpoint (same HTTPS origin): ');
    const clientId=await terminal.question('Registered native public client ID: ');
    const scope=await terminal.question('Requested scopes (space-separated, blank for default): ');
    const response=await authorizeMcp({authorizationEndpoint,tokenEndpoint,resource:choice.url,clientId,scope,
      openBrowser:async url=>{
        const shell=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
        await promisify(execFile)(shell,['-NoProfile','-NonInteractive','-Command','Start-Process -FilePath $env:ACB_MCP_AUTH_URL'],{windowsHide:true,env:{...process.env,ACB_MCP_AUTH_URL:url.href}});
      }});
    if(!choices().some(v=>v.key===choice.key))throw Error('Tool selection changed. Start again.');
    saveMcpCredential(vault,choice.key,response);
  }else throw Error('Cancelled.');
  console.log('Reopen the workbench and resume the idle managed thread to check the tool.');
}catch{console.error('MCP authentication did not complete. Check the synchronized tool, selected session and public client configuration.');process.exitCode=1;}
finally{terminal.close();db?.close();}
