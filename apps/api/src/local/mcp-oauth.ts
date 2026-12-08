import {createServer} from 'node:http';
import {randomBytes,createHash} from 'node:crypto';
import {once} from 'node:events';
import {toolSourceUrl,exchangeOAuthCode} from './tool-source.ts';

type Options={
  authorizationEndpoint:string;tokenEndpoint:string;resource:string;clientId:string;scope:string;
  openBrowser:(url:URL)=>Promise<void>;
  exchange?:typeof exchangeOAuthCode;
};
/** Endpoints and public client registration are supplied explicitly by the local owner. */
export async function authorizeMcp(options:Options){
  const authorization=toolSourceUrl(options.authorizationEndpoint),token=toolSourceUrl(options.tokenEndpoint);
  const resource=toolSourceUrl(options.resource).href;
  if(authorization.origin!==token.origin||!options.clientId.trim()||options.clientId.length>512||options.scope.length>1024)
    throw Error('TOOL_OAUTH_CONFIGURATION');
  const state=randomBytes(32).toString('base64url'),verifier=randomBytes(48).toString('base64url');
  const server=createServer();
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const address=server.address();
  if(!address||typeof address==='string')throw Error('TOOL_OAUTH_CALLBACK');
  const host='127.0.0.1:'+address.port,redirect='http://'+host+'/callback';
  let accept!:(code:string)=>void,deny!:(reason:Error)=>void;
  const callback=new Promise<string>((resolve,reject)=>{accept=resolve;deny=reject;});
  const timer=setTimeout(()=>deny(Error('TOOL_OAUTH_TIMEOUT')),180000);
  let consumed=false;
  try{
    server.on('request',(request,response)=>{
      response.setHeader('Cache-Control','no-store');
      response.setHeader('Referrer-Policy','no-referrer');
      let url:URL;
      try{url=new URL(request.url??'',redirect);}catch{response.writeHead(400).end();return;}
      if(consumed||request.method!=='GET'||request.headers.host!==host||url.origin!=='http://'+host||url.pathname!=='/callback'||
          url.searchParams.getAll('state').length!==1||url.searchParams.get('state')!==state){
        response.writeHead(400).end();return;
      }
      consumed=true;
      const codes=url.searchParams.getAll('code');
      response.end('Return to AI Collaboration Board.');
      if(url.searchParams.has('error')||codes.length!==1||!codes[0]||codes[0].length>4096)deny(Error('TOOL_OAUTH_DENIED'));
      else accept(codes[0]);
    });
    const common={client_id:options.clientId,resource,redirect_uri:redirect};
    authorization.search=new URLSearchParams({...common,state,response_type:'code',code_challenge_method:'S256',
      code_challenge:createHash('sha256').update(verifier).digest('base64url'),...(options.scope?{scope:options.scope}:{})}).toString();
    const [code]=await Promise.all([callback,options.openBrowser(authorization)]);
    const form=new URLSearchParams({...common,code,code_verifier:verifier,grant_type:'authorization_code'});
    return JSON.parse((await (options.exchange??exchangeOAuthCode)(token.href,form)).toString('utf8'));
  }finally{clearTimeout(timer);server.closeAllConnections();server.close();}
}
