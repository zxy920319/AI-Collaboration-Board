import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {enqueueReport,flushReports,readOutbox} from '../src/outbox.ts';
import {ProtocolError} from '../src/protocol.ts';
test('encrypted reports preserve original keys and order across restart and lost responses',async t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-outbox-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const access:any={directory:root,identity:{agent:{id:'agent'},project:{id:'project'},session:{id:'session'}},crypt:(b:Buffer,decode:boolean)=>decode?Buffer.from(b.toString(),'base64'):Buffer.from(b.toString('base64'))};
 const events=[{key:'one',ticketId:'ticket-a',command:'progress',path:'/executions/ex-a/progress',body:{summary:'First private report'},etag:'old',taskVersion:1,epoch:1,snapshot:'snap'},{key:'two',ticketId:'ticket-a',command:'progress',path:'/executions/ex-a/progress',body:{summary:'Second'},etag:'old',taskVersion:1,epoch:1,snapshot:'snap'}];
 for(const event of events)enqueueReport(access,event);enqueueReport(access,events[0]!);assert.equal(readOutbox(access).length,2);assert.ok(!readFileSync(join(root,'outbox.dpapi'),'utf8').includes('private report'));
 const keys:string[]=[];let lost=true;const sender=async(_access:any,method:string,path:string,_body?:object,_etag?:string,key?:string)=>{if(method==='GET')return path.endsWith('/context')?{snapshot_id:'snap'}:{state:'in_progress',task_version:1,assignment_epoch:1,etag:'new'};keys.push(key!);if(lost){lost=false;throw new ProtocolError('DELIVERY_UNKNOWN',0);}return {id:key};};
 await flushReports(access,sender);assert.equal(readOutbox(access).length,2);const done=await flushReports(access,sender);assert.equal(done.delivered,2);assert.deepEqual(keys,['one','one','two']);assert.equal(readOutbox(access).length,0);
});
test('a stale requirement is retained for review instead of being blindly replayed',async t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-outbox-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const access:any={directory:root,identity:{agent:{id:'a'},project:{id:'p'},session:{id:'s'}},crypt:(b:Buffer)=>b};
 enqueueReport(access,{key:'original',ticketId:'ticket',command:'complete',path:'/executions/e/complete',body:{summary:'Old result'},etag:'old',taskVersion:1,epoch:1,snapshot:'old-snapshot'});
 const sender=async(_a:any,method:string,path:string)=>{if(method==='GET')return path.endsWith('/context')?{snapshot_id:'new-snapshot'}:{state:'in_progress',task_version:2,assignment_epoch:1,etag:'new'};throw new ProtocolError('VERSION_MISMATCH',412);};
 const flushed=await flushReports(access,sender);assert.equal(flushed.delivered,0);assert.equal(flushed.needsReview,1);assert.equal(readOutbox(access)[0]!.state,'needs_review');
});
