import assert from 'node:assert/strict';
import {test} from 'node:test';
import https from 'node:https';
import {syncBuiltinESMExports} from 'node:module';
import {Readable} from 'node:stream';
import {EventEmitter} from 'node:events';
import {createNativeToolEgress} from '../src/local/native-tool-egress.ts';

test('native MCP egress pins public DNS/TLS/peer, strips ambient credentials and refuses redirects/private answers',async t=>{
 let addresses=[{address:'8.8.8.8',family:4}],calls=0,last:any,body:Buffer|undefined,reply={peer:'8.8.8.8',status:200,headers:{'content-type':'application/json','mcp-session-id':'owned-session'} as Record<string,string>,chunks:[Buffer.from('{"jsonrpc":"2.0","id":1,"result":{}}')]};
 t.mock.method(https,'request',(options:any,receive:(r:any)=>void)=>{calls++;last=options;const req:any=new EventEmitter();req.destroy=()=>req;req.end=(bytes:Buffer)=>{body=bytes;setImmediate(()=>{const res:any=Readable.from(reply.chunks);res.statusCode=reply.status;res.headers=reply.headers;res.socket={remoteAddress:reply.peer};receive(res);});};return req;});syncBuiltinESMExports();t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports();});
 const egress=createNativeToolEgress({resolve:async()=>addresses});t.after(()=>egress.close());const configured=await egress.configure('owned-session',[{name:'docs',url:'https://example.com/mcp',auth:'none'}],()=>{}),endpoint=configured.servers.acb_docs!.url;
 const request=()=>fetch(endpoint,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer MUST_NOT_FORWARD',cookie:'secret=VALUE','mcp-session-id':'native-session','mcp-protocol-version':'2025-03-26'},body:'{"jsonrpc":"2.0","id":1,"method":"tools/list"}'});
 const first=await request();assert.equal(first.status,200);assert.equal(first.headers.get('mcp-session-id'),'owned-session');assert.equal((await first.json()).id,1);assert.equal(last.hostname,'8.8.8.8');assert.equal(last.servername,'example.com');assert.equal(last.rejectUnauthorized,true);assert.equal(last.agent,false);assert.equal(last.headers.Authorization,undefined);assert.equal(last.headers.Cookie,undefined);assert.equal(last.headers['mcp-session-id'],'native-session');assert.equal(last.headers.Host,'example.com');assert.match(body!.toString(),/tools\/list/);
 addresses=[{address:'127.0.0.1',family:4}];assert.equal((await request()).status,502);assert.equal(calls,1);
 addresses=[{address:'8.8.8.8',family:4},{address:'10.0.0.1',family:4}];assert.equal((await request()).status,502);assert.equal(calls,1);
 addresses=[{address:'8.8.8.8',family:4}];reply={...reply,status:302,headers:{location:'https://127.0.0.1/private'}};assert.equal((await request()).status,502);assert.equal(calls,2);
 reply={...reply,status:200,peer:'127.0.0.1'};assert.equal((await request()).status,502);
 assert.equal((await fetch(endpoint+'?redirect=private',{method:'POST'})).status,404);assert.equal((await fetch(endpoint,{headers:{Origin:'https://attacker.example'}})).status,403);
});
test('MCP egress revocation and replacement invalidate old capabilities without forwarding another request',async t=>{
 let authorized=true,calls=0;const egress=createNativeToolEgress({resolve:async()=>{calls++;authorized=false;return [{address:'8.8.8.8',family:4}];}});t.after(()=>egress.close());
 const definition={name:'docs',url:'https://example.com/mcp',auth:'none' as const},one=await egress.configure('session',[definition],()=>{if(!authorized)throw Error('TOOL_AUTHORIZATION_REQUIRED');});
 assert.equal((await fetch(one.servers.acb_docs!.url,{method:'POST',body:'{}'})).status,502);assert.equal(calls,1);
 authorized=true;await egress.configure('session',[],()=>{});assert.equal((await fetch(one.servers.acb_docs!.url,{method:'POST',body:'{}'})).status,404);
 const oauth=await egress.configure('session',[{...definition,auth:'oauth'}],()=>{});assert.deepEqual(oauth.servers,{},'OAuth is not silently delegated or supplied credentials');
});
test('MCP request/response sizes and DNS time are bounded, including streamed responses without content length',async t=>{
 let calls=0,response={headers:{'content-type':'application/json','content-length':String(17*1024*1024)} as Record<string,string>,chunks:[Buffer.from('{}')]};
 t.mock.method(https,'request',(_options:any,receive:(r:any)=>void)=>{calls++;const req:any=new EventEmitter();req.destroy=()=>req;req.end=()=>setImmediate(()=>{const res:any=Readable.from(response.chunks);res.statusCode=200;res.headers=response.headers;res.socket={remoteAddress:'8.8.8.8'};receive(res);});return req;});syncBuiltinESMExports();t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports();});
 const egress=createNativeToolEgress({resolve:async()=>[{address:'8.8.8.8',family:4}]});t.after(()=>egress.close());const endpoint=(await egress.configure('bounded',[{name:'docs',url:'https://example.com/mcp',auth:'none'}],()=>{})).servers.acb_docs!.url;
 assert.equal((await fetch(endpoint,{method:'POST',body:'{}'})).status,502);
 const count=calls;const large=await fetch(endpoint,{method:'POST',body:Buffer.alloc(1024*1024+1)});assert.equal(large.status,413);assert.equal(calls,count);
 response={headers:{'content-type':'application/json'},chunks:[Buffer.alloc(16*1024*1024),Buffer.from('overflow')]};let refused=false,observed='';try{const r=await fetch(endpoint,{method:'POST',body:'{}'}),output=await r.arrayBuffer();observed=JSON.stringify({status:r.status,bytes:output.byteLength,calls});refused=r.status===502&&output.byteLength<1024;}catch{refused=true;}assert.equal(refused,true,'oversized streams must fail, never complete as truncated successful MCP output '+observed);
 const timeout=createNativeToolEgress({timeoutMs:25,resolve:async()=>new Promise(()=>{})});t.after(()=>timeout.close());const delayed=(await timeout.configure('bounded',[{name:'docs',url:'https://example.com/mcp',auth:'none'}],()=>{})).servers.acb_docs!.url;assert.equal((await fetch(delayed,{method:'POST',body:'{}'})).status,502);
});

test('credentialed MCP adds only its current scoped Bearer at the native HTTPS boundary',async t=>{
 let token:string|null='local-fixture',sent=0;
 t.mock.method(https,'request',(options:any,receive:(r:any)=>void)=>{
   sent++;assert.equal(options.headers.Authorization,'Bearer local-fixture');assert.equal(options.headers.cookie,undefined);
   const req:any=new EventEmitter();req.destroy=()=>req;req.end=()=>setImmediate(()=>{
     const res:any=Readable.from([Buffer.from('{}')]);res.statusCode=200;res.headers={};res.socket={remoteAddress:'8.8.8.8'};receive(res);
   });return req;
 });syncBuiltinESMExports();t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports();});
 const egress=createNativeToolEgress({resolve:async()=>[{address:'8.8.8.8',family:4}],credential:scope=>scope==='selected'?token:null});
 t.after(()=>egress.close());
 const {servers}=await egress.configure('session',[{name:'docs',url:'https://example.com/mcp',auth:'oauth',credentialScope:'selected'}],()=>{});
 assert.ok(!JSON.stringify(servers).includes(token!));
 const endpoint=servers.acb_docs!.url;
 assert.equal((await fetch(endpoint,{headers:{Authorization:'Bearer ignored',Cookie:'ignored=1'}})).status,200);
 token=null;assert.equal((await fetch(endpoint)).status,401);assert.equal(sent,1);
});
