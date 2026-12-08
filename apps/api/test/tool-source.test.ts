import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import https from 'node:https';
import {syncBuiltinESMExports} from 'node:module';
import {Readable} from 'node:stream';
import {EventEmitter} from 'node:events';
const sourceModule=()=>import(new URL('../src/local/tool-source.ts',import.meta.url).href).catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});

test('Skill scalar subset refuses malformed quotes, comment-only/null/typed values and ambiguous mappings',async()=>{
 const module=await sourceModule();
 for(const description of ['"unterminated',"'unterminated",'# only comment','null','true','123','Desc: unexpected mapping','Desc # comment','[value]','&alias text','!!str value']){const body=Buffer.from(`---\nname: bounded\ndescription: ${description}\n---\nBody`);assert.throws(()=>module.parseToolArtifact('skill',body,createHash('sha256').update(body).digest('hex')),/TOOL_FORMAT_UNSUPPORTED/,description);}
 for(const description of ['"A description: with colon"',"'Review owner''s sources'",'Review exact sources.','复核明确授权的来源']){const body=Buffer.from(`---\nname: bounded\ndescription: ${description}\n---\nBody`);assert.equal(module.parseToolArtifact('skill',body,createHash('sha256').update(body).digest('hex')).name,'bounded');}
});

test('native tool sources reject nonpublic destinations including mapped IPv6 before any request',async()=>{
 const module=await sourceModule();assert.equal(typeof module.publicToolAddress,'function');
 for(const address of ['127.0.0.1','10.2.3.4','172.31.0.1','192.168.1.1','169.254.169.254','100.64.1.2','0.0.0.0','224.1.1.1','::1','::ffff:127.0.0.1','::ffff:a00:1','fe80::1','fc00::1','2001:db8::1','2002:a00:1::1'])assert.equal(module.publicToolAddress(address),false,address);
 for(const address of ['8.8.8.8','1.1.1.1','2606:4700:4700::1111'])assert.equal(module.publicToolAddress(address),true,address);
 for(const url of ['http://example.com/tool','https://user:secret@example.com/tool','https://example.com/tool?token=secret','https://example.com/tool#v1','https://localhost/tool','https://example.local/tool','file:///C:/private','https://127.0.0.1/tool'])assert.throws(()=>module.toolSourceUrl(url),/TOOL_SOURCE_DENIED/,url);
 assert.equal(module.toolSourceUrl('https://example.com/pinned/SKILL.md').hostname,'example.com');
});

test('static tool artifact parsers require exact bytes/hash and prohibit dependency installers and credential-bearing MCP configuration',async()=>{
 const module=await sourceModule();assert.equal(typeof module.parseToolArtifact,'function');
 const body=Buffer.from('---\nname: bounded-skill\ndescription: Check only explicit project sources.\n---\nStatic instructions.\n'),sha=createHash('sha256').update(body).digest('hex');
 const skill=module.parseToolArtifact('skill',body,sha);assert.equal(skill.name,'bounded-skill');assert.equal(skill.body,body.toString('utf8'));
 assert.throws(()=>module.parseToolArtifact('skill',body,'0'.repeat(64)),/TOOL_CHECKSUM_MISMATCH/);
 assert.throws(()=>module.parseToolArtifact('skill',Buffer.from([0xff]),createHash('sha256').update(Buffer.from([0xff])).digest('hex')),/TOOL_FORMAT_UNSUPPORTED/);
 for(const text of ['---\nname: safe\ndescription: Desc\ndependencies: [npm:bad]\n---\nBody','---\nname: ../bad\ndescription: Desc\n---\nBody','---\nname: a\nname: b\ndescription: Desc\n---\nBody']){const bytes=Buffer.from(text);assert.throws(()=>module.parseToolArtifact('skill',bytes,createHash('sha256').update(bytes).digest('hex')),/TOOL_FORMAT_UNSUPPORTED/);}
 const mcp=Buffer.from(JSON.stringify({name:'docs',transport:'http',url:'https://developers.openai.com/mcp',auth:'none'}));
 assert.deepEqual(module.parseToolArtifact('mcp',mcp,createHash('sha256').update(mcp).digest('hex')),{kind:'mcp',name:'docs',url:'https://developers.openai.com/mcp',auth:'none'});
 for(const config of [{name:'server',transport:'stdio',command:'npm install tool'}, {name:'server',transport:'http',url:'https://example.com/mcp',auth:'none',headers:{Authorization:'secret'}},{name:'server',transport:'http',url:'http://127.0.0.1/mcp',auth:'none'}]){const bytes=Buffer.from(JSON.stringify(config));assert.throws(()=>module.parseToolArtifact('mcp',bytes,createHash('sha256').update(bytes).digest('hex')),/TOOL_FORMAT_UNSUPPORTED|TOOL_SOURCE_DENIED/);}
});

test('pinned source reads recheck authorization after DNS and never contact mixed public/private answers',async()=>{
 const module=await sourceModule();assert.equal(typeof module.readHttpsToolSource,'function');let checks=0;
 await assert.rejects(module.readHttpsToolSource('https://example.com/skill.md',{resolve:async()=>[{address:'8.8.8.8',family:4},{address:'10.0.0.1',family:4}],authorize:()=>{checks++;}}),/TOOL_SOURCE_DENIED/);assert.equal(checks,1);
 let authorized=true;
 await assert.rejects(module.readHttpsToolSource('https://example.com/skill.md',{resolve:async()=>{authorized=false;return [{address:'8.8.8.8',family:4}];},authorize:()=>{if(!authorized)throw Error('GRANT_REVOKED');}}),/GRANT_REVOKED/);
 await assert.rejects(module.readHttpsToolSource('http://127.0.0.1/tool'),/TOOL_SOURCE_DENIED/);
});

test('HTTPS source reader pins TLS/peer and bounds redirects headers and streamed bytes without ambient credentials',async t=>{
 const module=await sourceModule();let calls=0,lastOptions:any;
 let response={status:200,peer:'8.8.8.8',headers:{} as Record<string,string>,chunks:[Buffer.from('Pinned static body')]};
 t.mock.method(https,'request',(options:any,receive:(res:any)=>void)=>{
  calls++;lastOptions=options;
  const req:any=new EventEmitter();req.destroy=()=>req;
  req.end=()=>setImmediate(()=>{const res:any=Readable.from(response.chunks);res.statusCode=response.status;res.headers=response.headers;res.socket={remoteAddress:response.peer};receive(res);});return req;
 });syncBuiltinESMExports();t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports();});
 const read=()=>module.readHttpsToolSource('https://example.com/pinned.md',{resolve:async()=>[{address:'8.8.8.8',family:4}]});
 assert.deepEqual(await read(),Buffer.from('Pinned static body'));assert.equal(lastOptions.hostname,'8.8.8.8');assert.equal(lastOptions.servername,'example.com');assert.equal(lastOptions.rejectUnauthorized,true);assert.equal(lastOptions.agent,false);assert.equal(lastOptions.headers.Host,'example.com');assert.equal(lastOptions.headers.Cookie,undefined);assert.equal(lastOptions.headers.Authorization,undefined);assert.equal(lastOptions.headers['Accept-Encoding'],'identity');
 response={...response,status:302,headers:{location:'https://127.0.0.1/private'}};const before=calls;await assert.rejects(read(),/TOOL_SOURCE_REDIRECT/);assert.equal(calls,before+1);
 response={...response,status:200,peer:'127.0.0.1',headers:{}};await assert.rejects(read(),/TOOL_SOURCE_DENIED/);
 response={...response,peer:'8.8.8.8',headers:{'content-length':String(2*1024*1024)}};await assert.rejects(read(),/TOOL_SOURCE_LIMIT/);
 response={...response,headers:{},chunks:[Buffer.alloc(1024*1024),Buffer.from('overflow')]};await assert.rejects(read(),/TOOL_SOURCE_LIMIT/);
 response={...response,status:401,chunks:[]};await assert.rejects(read(),/TOOL_SOURCE_UNAVAILABLE/);
});
