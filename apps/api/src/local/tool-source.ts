import {BlockList,isIP} from 'node:net';
import {createHash} from 'node:crypto';
import {lookup} from 'node:dns/promises';
import {request} from 'node:https';

export const maximumToolBytes=1024*1024;
const denied=()=>{throw Error('TOOL_SOURCE_DENIED');};
const unsupported=()=>{throw Error('TOOL_FORMAT_UNSUPPORTED');};
const blocked=new BlockList(),globalV6=new BlockList();
for(const [address,prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]] as const)blocked.addSubnet(address,prefix,'ipv4');
globalV6.addSubnet('2000::',3,'ipv6');
for(const [address,prefix]of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20]] as const)blocked.addSubnet(address,prefix,'ipv6');
export function publicToolAddress(address:string){const family=isIP(address);return family===4?!blocked.check(address,'ipv4'):family===6&&globalV6.check(address,'ipv6')&&!blocked.check(address,'ipv6');}
/** Native synchronization accepts explicit public HTTPS objects, not generic URLs. */
export function toolSourceUrl(source:string):URL {
 let url:URL;try{url=new URL(source);}catch{return denied();}
 const host=url.hostname.toLowerCase();
 if(source.length>2048||url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.port&&url.port!=='443'||!host.includes('.')||host.endsWith('.')||isIP(host.replace(/^\[|\]$/g,''))||/(?:^|\.)(?:localhost|local|internal|localdomain|home|lan|test|invalid)$/.test(host))return denied();
 return url;
}
type ToolDnsAddress={address:string;family:number};
type ReadOptions={resolve?:(host:string)=>Promise<ToolDnsAddress[]>;authorize?:()=>void;timeoutMs?:number};
/** Resolve once, reject every nonpublic answer, then dial the literal approved IP.
 * TLS still verifies the original DNS name; no redirects, ambient headers or proxy.
 */
export async function readHttpsToolSource(source:string,options:ReadOptions={}):Promise<Buffer>{
 return pinnedExchange(source,options);
}
export function exchangeOAuthCode(endpoint:string,form:URLSearchParams){
 return pinnedExchange(endpoint,{},Buffer.from(form.toString()));
}
async function pinnedExchange(source:string,options:ReadOptions,form?:Buffer):Promise<Buffer>{
 const authorize=options.authorize??(()=>{});authorize();const url=toolSourceUrl(source),timeoutMs=options.timeoutMs??15000;
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<10||timeoutMs>15000)throw Error('TOOL_SOURCE_LIMIT');
 const signal=AbortSignal.timeout(timeoutMs);
 const resolving=(options.resolve??(host=>lookup(host,{all:true,verbatim:true})))(url.hostname);
 let onAbort:()=>void=()=>{};
 const aborted=new Promise<never>((_,reject)=>{onAbort=()=>reject(Error('TOOL_SOURCE_TIMEOUT'));signal.addEventListener('abort',onAbort,{once:true});});
 let addresses:ToolDnsAddress[];
 try{addresses=await Promise.race([resolving,aborted]);}catch(error){if(signal.aborted)throw Error('TOOL_SOURCE_TIMEOUT');throw Error('TOOL_SOURCE_UNAVAILABLE');}finally{signal.removeEventListener('abort',onAbort);}
 if(!addresses.length||addresses.length>64||addresses.some(a=>![4,6].includes(a.family)||isIP(a.address)!==a.family||!publicToolAddress(a.address)))return denied();
 if(signal.aborted)throw Error('TOOL_SOURCE_TIMEOUT');authorize();
 const chosen=addresses[0]!,peer=new BlockList();peer.addAddress(chosen.address,chosen.family===4?'ipv4':'ipv6');
 return await new Promise<Buffer>((resolve,reject)=>{
  const req=request({hostname:chosen.address,family:chosen.family,port:443,path:url.pathname,method:form?'POST':'GET',servername:url.hostname,agent:false,rejectUnauthorized:true,signal,headers:{Host:url.host,Accept:form?'application/json':'application/octet-stream',...(form?{'Content-Type':'application/x-www-form-urlencoded','Content-Length':form.length}:{}),'Accept-Encoding':'identity','User-Agent':'AI-Collaboration-Board/0.1.0'}},res=>{
   const fail=(code:string)=>{res.destroy();req.destroy();reject(Error(code));};
   const remote=res.socket.remoteAddress,family=remote?isIP(remote):0;
   if(!remote||!family||!peer.check(remote,family===4?'ipv4':'ipv6')){fail('TOOL_SOURCE_DENIED');return;}
   if(res.statusCode!==200){fail(res.statusCode&&res.statusCode>=300&&res.statusCode<400?'TOOL_SOURCE_REDIRECT':'TOOL_SOURCE_UNAVAILABLE');return;}
   const length=res.headers['content-length'];if(length&&(!/^\d+$/.test(length)||Number(length)>maximumToolBytes)){fail('TOOL_SOURCE_LIMIT');return;}
   const chunks:Buffer[]=[];let size=0;
   res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>maximumToolBytes){fail('TOOL_SOURCE_LIMIT');return;}chunks.push(chunk);});
   res.once('error',()=>reject(Error(signal.aborted?'TOOL_SOURCE_TIMEOUT':'TOOL_SOURCE_UNAVAILABLE')));
   res.once('end',()=>{try{authorize();resolve(Buffer.concat(chunks,size));}catch(error){reject(error);}});
  });
  req.once('error',()=>reject(Error(signal.aborted?'TOOL_SOURCE_TIMEOUT':'TOOL_SOURCE_UNAVAILABLE')));req.end(form);
 });
}
export type StaticSkill={kind:'skill';name:string;body:string};
export type StaticMcp={kind:'mcp';name:string;url:string;auth:'none'|'oauth'};
const toolName=/^[a-z0-9][a-z0-9-]{0,62}$/;
export function parseToolArtifact(kind:'skill'|'mcp',bytes:Buffer,expectedSha256:string):StaticSkill|StaticMcp {
 if(bytes.length<1||bytes.length>maximumToolBytes)throw Error('TOOL_SOURCE_LIMIT');
 if(!/^[a-f0-9]{64}$/.test(expectedSha256)||createHash('sha256').update(bytes).digest('hex')!==expectedSha256)throw Error('TOOL_CHECKSUM_MISMATCH');
 let body:string;try{body=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return unsupported();}
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(body))return unsupported();
 if(kind==='mcp'){
  let value:any;try{value=JSON.parse(body);}catch{return unsupported();}
  if(!value||Array.isArray(value)||Object.keys(value).sort().join(',')!=='auth,name,transport,url'||typeof value.name!=='string'||!toolName.test(value.name)||value.transport!=='http'||typeof value.url!=='string'||!['none','oauth'].includes(value.auth))return unsupported();
  return {kind:'mcp',name:value.name,url:toolSourceUrl(value.url).href,auth:value.auth};
 }
 const front=body.match(/^---\r?\n([\s\S]{1,8192}?)\r?\n---(?:\r?\n|$)/);if(!front)return unsupported();
 const fields=new Map<string,string>();
 for(const line of front[1]!.split(/\r?\n/)){
  const field=line.match(/^(name|description): ([^\r\n]+)$/);if(!field||fields.has(field[1]!))return unsupported();
  let value=field[2]!.trim();
  if(value.startsWith('"')){try{value=JSON.parse(value);}catch{return unsupported();}if(typeof value!=='string')return unsupported();}
  else if(value.startsWith("'")){if(!/^'(?:[^']|'')*'$/.test(value))return unsupported();value=value.slice(1,-1).replaceAll("''", "'");}
  else if(/^[\-?:,\[\]{}#&*!|>'"%@`]/.test(value)||/:(?:\s|$)|\s#/.test(value)||/^(?:null|~|true|false|yes|no|on|off|[+-]?(?:\d.*|\.\d.*|\.inf|\.nan))$/i.test(value))return unsupported();
  if(!value||/[\u0000-\u001f\u007f]/.test(value)||value.length>1024)return unsupported();fields.set(field[1]!,value);
 }
 const name=fields.get('name');if(fields.size!==2||!name||!toolName.test(name)||!fields.get('description'))return unsupported();
 return {kind:'skill',name,body};
}
