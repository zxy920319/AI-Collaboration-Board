import {createHash} from 'node:crypto';
import type {SecretVault} from './secrets.ts';

export function mcpCredentialScope(project:string,session:string,revision:number,entry:string,sha256:string,url:string){
  return createHash('sha256').update(JSON.stringify([project,session,revision,entry,sha256,url])).digest('hex').slice(0,60);
}
export function saveMcpCredential(vault:Pick<SecretVault,'set'>,scope:string,response:any,now=Date.now()){
  const token=response?.access_token,seconds=response?.expires_in;
  if(typeof token!=='string'||!/^[-A-Za-z0-9._~+/]{1,8192}=*$/.test(token)||token.length>8192||
     String(response.token_type).toLowerCase()!=='bearer'||!Number.isSafeInteger(seconds)||seconds<=0)
    throw Error('TOOL_OAUTH_INVALID_RESPONSE');
  vault.set('mcp-'+scope,JSON.stringify({scope,token,expires:now+Math.min(seconds,86400)*1000}));
}
export function readMcpCredential(vault:Pick<SecretVault,'get'>,scope:string,now=Date.now()):string|null{
  try {
    const record=JSON.parse(vault.get('mcp-'+scope));
    return record.scope===scope&&Number.isSafeInteger(record.expires)&&record.expires>now&&typeof record.token==='string'?record.token:null;
  }catch{return null;}
}
