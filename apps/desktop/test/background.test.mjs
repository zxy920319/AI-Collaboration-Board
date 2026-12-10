import assert from 'node:assert/strict';
import {test} from 'node:test';
import {EventEmitter} from 'node:events';
import {mkdtempSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startBackground} from '../background.mjs';
test('browser close has no service lifetime authority and explicit exit persists user intent',async t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-background-'));t.after(()=>rmSync(root,{recursive:true,force:true}));let stops=0,opens=0;const tray=new EventEmitter();tray.close=async()=>{};const child=new EventEmitter();child.exitCode=null;child.signalCode=null;
 const runtime={origin:'http://127.0.0.1:3210',ownerId:'owner',pairingCode:'a'.repeat(64),child,stop:async()=>{stops++;}};
 const background=await startBackground({dataDirectory:root,start:async()=>runtime,trayFactory:async()=>tray,openBrowser:async()=>{opens++;},bindNative:async()=>({close:async()=>{}}),synchronize:async()=>{},leaseFactory:async()=>({close:async()=>{}})});
 await background.open();assert.equal(opens,1);assert.equal(stops,0);await background.stop({explicit:true});assert.equal(stops,1);assert.equal(existsSync(join(root,'.witchup-explicit-exit')),true);
});

test('startup storage failures are preserved instead of mistaken for an existing background',async t=>{
 const root=mkdtempSync(join(tmpdir(),'witchup-background-failure-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 await assert.rejects(startBackground({dataDirectory:root,leaseFactory:async()=>{throw Error('PROFILE_STORAGE_DENIED');}}),/PROFILE_STORAGE_DENIED/);
});

test('background startup retains explicit upgrade recovery without preparing an owned browser',async()=>{
 const {startBackgroundSession}=await import('../background.mjs');let attempts=0,managed=0;
 const result=await startBackgroundSession({dataDirectory:'owned',start:async()=>{attempts++;throw Error('UPGRADE_RETENTION_LIMIT');},manage:async()=>{managed++;return {action:'cancel'};}});
 assert.equal(result.cancelled,true);assert.equal(attempts,1);assert.equal(managed,1);
});

test('hidden Windows tray starts and closes without owning a browser',{skip:process.platform!=='win32'},async()=>{
 const {createTray}=await import('../tray.mjs');const tray=await createTray();await tray.close();
});

test('repeated background launch discovers the existing listener and occupied requested port fails safely',{timeout:45000,skip:process.platform!=='win32'},async t=>{
 const {createServer}=await import('node:net');const {startRuntime}=await import('../runtime.mjs');const root=mkdtempSync(join(tmpdir(),'witchup-background-reuse-'));let first;
 t.after(async()=>{await first?.stop();rmSync(root,{recursive:true,force:true});});const tray=new EventEmitter();tray.close=async()=>{};let opened;
 first=await startBackground({dataDirectory:root,trayFactory:async()=>tray,bindNative:async()=>({close:async()=>{}}),synchronize:async()=>{},openBrowser:async url=>{opened=url;}});
 const second=await startBackground({dataDirectory:root,initialOpen:true,openBrowser:async url=>{opened=url;}});assert.equal(second.reused,true);assert.equal(second.origin,first.origin);assert.equal(opened,first.origin+'/');assert.equal(first.runtime.child.exitCode,null);
 await first.stop();first=undefined;const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{await assert.rejects(startRuntime({dataDirectory:root,background:true,port:server.address().port}),/STARTUP_FAILED/);}finally{await new Promise(r=>server.close(r));}
});

test('an installed background never starts a version that lost the selected pointer',async t=>{
 const {assertInstalledVersion}=await import('../background.mjs');const root=mkdtempSync(join(tmpdir(),'witchup-version-pointer-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const {writeFileSync,mkdirSync}=await import('node:fs');mkdirSync(join(root,'versions','v1'),{recursive:true});writeFileSync(join(root,'current.json'),JSON.stringify({version:'v2'}));
 assert.throws(()=>assertInstalledVersion({installationRoot:root,packageDirectory:join(root,'versions','v1')}),/INSTALLATION_VERSION_CHANGED/);writeFileSync(join(root,'current.json'),JSON.stringify({version:'v1'}));assert.doesNotThrow(()=>assertInstalledVersion({installationRoot:root,packageDirectory:join(root,'versions','v1')}));
});
