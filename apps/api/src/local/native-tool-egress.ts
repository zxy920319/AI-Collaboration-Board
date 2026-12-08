import {createServer,type IncomingMessage,type ServerResponse} from 'node:http';
import {request} from 'node:https';
import {lookup} from 'node:dns/promises';
import {BlockList,isIP} from 'node:net';
import {randomBytes} from 'node:crypto';
import {publicToolAddress,toolSourceUrl,maximumToolBytes} from './tool-source.ts';

type Definition={name:string;url:string;auth:'none'|'oauth';credentialScope?:string};
type Options={credential?:(scope:string)=>string|null;resolve?:(host:string)=>Promise<{address:string;family:number}[]>;timeoutMs?:number};
type Registration={credentialScope?:string;session:string;url:string;authorize:()=>void};
const responseLimit=16*1024*1024;
/** Native-only MCP transport. The provider receives an ephemeral loopback
 * capability, never a raw third-party endpoint or ambient credentials. Every
 * upstream exchange resolves/validates/pins public HTTPS independently. */
export function createNativeToolEgress(options:Options={}){
 const registrations=new Map<string,Registration>(),controllers=new Set<AbortController>();let port:number|undefined,starting:Promise<void>|undefined,stopping=false;
 const timeoutMs=options.timeoutMs??30000;if(!Number.isSafeInteger(timeoutMs)||timeoutMs<10||timeoutMs>30000)throw Error('TOOL_SOURCE_LIMIT');
 const server=createServer((req,res)=>{void serve(req,res).catch(()=>fail(res,502));});server.requestTimeout=10000;server.headersTimeout=10000;server.maxHeadersCount=32;server.unref();
 function fail(res:ServerResponse,status:number){if(res.headersSent){res.destroy();return;}res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32000,message:'Native MCP transport unavailable'}}));}
 async function serve(req:IncomingMessage,res:ServerResponse){
  if(req.headers.host!==`127.0.0.1:${port}`||!['127.0.0.1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress??'')||req.headers.origin!==undefined){fail(res,403);return;}
  const registration=registrations.get(req.url??'');if(!registration){fail(res,404);return;}
  if(!['POST','GET','DELETE'].includes(req.method??'')){fail(res,405);return;}
  const controller=new AbortController();controllers.add(controller);const timer=setTimeout(()=>controller.abort(),timeoutMs);
  let upstream:ReturnType<typeof request>|undefined,upstreamResponse:IncomingMessage|undefined,aborted:()=>void=()=>{},size=0;
  const closed=()=>controller.abort();res.once('close',closed);
  try{
   registration.authorize();const chunks:Buffer[]=[];
   for await(const chunk of req){size+=chunk.length;if(size>maximumToolBytes){fail(res,413);return;}chunks.push(Buffer.from(chunk));if(controller.signal.aborted)throw Error('TOOL_SOURCE_TIMEOUT');}
   const url=toolSourceUrl(registration.url),signal=controller.signal;
   const cancelled=new Promise<never>((_,reject)=>{aborted=()=>reject(Error('TOOL_SOURCE_TIMEOUT'));if(signal.aborted)aborted();else signal.addEventListener('abort',aborted,{once:true});});
   const addresses=await Promise.race([(options.resolve??(host=>lookup(host,{all:true,verbatim:true})))(url.hostname),cancelled]);
   if(!addresses.length||addresses.length>64||addresses.some(a=>![4,6].includes(a.family)||isIP(a.address)!==a.family||!publicToolAddress(a.address)))throw Error('TOOL_SOURCE_DENIED');
   registration.authorize();if(signal.aborted)throw Error('TOOL_SOURCE_TIMEOUT');
   const chosen=addresses.find(a=>a.family===4)??addresses[0]!,peer=new BlockList();peer.addAddress(chosen.address,chosen.family===4?'ipv4':'ipv6');
   const headers:Record<string,string>={Host:url.host,'Accept-Encoding':'identity','User-Agent':'AI-Collaboration-Board-MCP/0.1.0'};
   for(const name of ['accept','content-type','mcp-protocol-version','mcp-session-id','last-event-id']){const value=req.headers[name];if(typeof value==='string'&&value.length<=8192)headers[name]=value;}
   if(registration.credentialScope){
    const token=options.credential?.(registration.credentialScope);
    if(!token){fail(res,401);return;}
    headers.Authorization='Bearer '+token;
   }
   const bytes=Buffer.concat(chunks,size);if(bytes.length)headers['Content-Length']=String(bytes.length);
   await Promise.race([cancelled,new Promise<void>((resolve,reject)=>{
    upstream=request({hostname:chosen.address,family:chosen.family,port:443,path:url.pathname,method:req.method,servername:url.hostname,agent:false,rejectUnauthorized:true,signal,headers},incoming=>{
     upstreamResponse=incoming;const remote=incoming.socket.remoteAddress,family=remote?isIP(remote):0,status=incoming.statusCode??502;
     const rejectResponse=()=>{incoming.destroy();upstream?.destroy();reject(Error('TOOL_SOURCE_DENIED'));};
     if(!remote||!family||!peer.check(remote,family===4?'ipv4':'ipv6')||status>=300&&status<400||incoming.headers['content-encoding']&&incoming.headers['content-encoding']!=='identity'){rejectResponse();return;}
     const length=incoming.headers['content-length'];if(length&&(!/^\d+$/.test(length)||Number(length)>responseLimit)){rejectResponse();return;}
     try{registration.authorize();}catch(error){rejectResponse();return;}
     res.statusCode=status;res.setHeader('Cache-Control','no-store');
     for(const name of ['content-type','mcp-session-id','mcp-protocol-version']){const value=incoming.headers[name];if(typeof value==='string'&&value.length<=8192)res.setHeader(name,value);}
     let received=0,nextCheck=0,checkedBytes=0,failed=false;
     const streamFailure=(error:unknown)=>{failed=true;incoming.destroy();res.destroy();reject(error);};
     incoming.on('data',(chunk:Buffer)=>{if(failed)return;try{received+=chunk.length;if(received>responseLimit)throw Error('TOOL_SOURCE_LIMIT');if(received-checkedBytes>=65536||Date.now()>=nextCheck){registration.authorize();checkedBytes=received;nextCheck=Date.now()+250;}if(!res.write(chunk)){incoming.pause();res.once('drain',()=>incoming.resume());}}catch(error){streamFailure(error);}});
     incoming.once('end',()=>{if(failed)return;try{if(signal.aborted)throw Error('TOOL_SOURCE_TIMEOUT');registration.authorize();res.end();resolve();}catch(error){streamFailure(error);}});incoming.once('error',streamFailure);incoming.once('aborted',()=>streamFailure(Error('TOOL_SOURCE_UNAVAILABLE')));
    });upstream.once('error',reject);upstream.end(bytes);
   })]);
  }catch{fail(res,502);}
  finally{clearTimeout(timer);controller.signal.removeEventListener('abort',aborted);res.removeListener('close',closed);upstreamResponse?.destroy();upstream?.destroy();controllers.delete(controller);}
 }
 async function start(){if(stopping)throw Error('PROVIDER_DISCONNECTED');if(port)return;if(!starting)starting=new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{server.removeListener('error',reject);const address=server.address();if(!address||typeof address==='string'){reject(Error('CAPABILITY_UNAVAILABLE'));return;}port=address.port;resolve();});});await starting;}
 async function configure(session:string,definitions:Definition[],authorize:()=>void){
  if(definitions.length>100)throw Error('TOOL_SOURCE_LIMIT');authorize();for(const d of definitions){if(!/^[a-z0-9][a-z0-9-]{0,62}$/.test(d.name))throw Error('TOOL_FORMAT_UNSUPPORTED');toolSourceUrl(d.url);}
  const enabled=definitions.filter(d=>d.auth==='none'||d.credentialScope&&options.credential?.(d.credentialScope));
  if(enabled.length)await start();authorize();for(const [key,value]of registrations)if(value.session===session)registrations.delete(key);
  const servers:Record<string,{url:string;startup_timeout_sec:number}>={},origins:Record<string,string>={};
  for(const d of enabled){const key='/'+randomBytes(32).toString('hex'),name='acb_'+d.name;registrations.set(key,{session,url:d.url,authorize,...(d.auth==='oauth'&&d.credentialScope?{credentialScope:d.credentialScope}:{})});servers[name]={url:`http://127.0.0.1:${port}${key}`,startup_timeout_sec:15};origins[name]=`http://127.0.0.1:${port}`;}
  return {servers,origins};
 }
 function invalidate(){registrations.clear();for(const controller of controllers)controller.abort();}
 return {configure,invalidate,async close(){stopping=true;invalidate();if(starting)await starting.catch(()=>{});server.closeAllConnections();if(server.listening)await new Promise<void>(resolve=>server.close(()=>resolve()));}};
}
