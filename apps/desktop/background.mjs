import {secureDataDirectory} from '../api/dist/local/secrets.js';
import {startDesktopSession} from './upgrade-recovery.mjs';
import {existsSync,mkdirSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {acquireNativeFileLease} from '@witchup/native-runtime/lease';
import {agentDirectory} from '@witchup/native-runtime/paths';
import {startRuntime} from './runtime.mjs';
import {attachNativeBrowser} from './native-browser.mjs';
import {createTray,openBrowser as openDefaultBrowser,confirmQuit as askQuit} from './tray.mjs';
export function assertInstalledVersion({installationRoot=process.env.WITCHUP_INSTALL_ROOT,packageDirectory=fileURLToPath(new URL('../..',import.meta.url))}={}){
 if(!installationRoot)return;try{const selected=JSON.parse(readFileSync(join(installationRoot,'current.json'),'utf8')).version;if(!/^[a-zA-Z0-9.-]+$/.test(selected)||resolve(packageDirectory).toLowerCase()!==resolve(installationRoot,'versions',selected).toLowerCase())throw Error();}catch{throw Error('INSTALLATION_VERSION_CHANGED');}
}
export async function startBackground({dataDirectory,start=startRuntime,trayFactory=createTray,openBrowser=openDefaultBrowser,bindNative=attachNativeBrowser,synchronize,leaseFactory=acquireNativeFileLease,initialOpen=false,confirmQuit=askQuit}={}){
 const root=resolve(dataDirectory);secureDataDirectory(root);let lease;
 try{lease=await leaseFactory(root,'.acb-background-lock','LOCAL_WORKBENCH_BUSY');}catch(error){if(error.message!='LOCAL_WORKBENCH_BUSY')throw error;const {resolveBridge}=await import('../cli/dist/bridge.js');const origin=resolveBridge(root).origin;if(initialOpen)await openBrowser(origin+'/');return {origin,reused:true,open:()=>openBrowser(origin+'/')};}
 const exitFile=join(root,'.witchup-explicit-exit');if(existsSync(exitFile))unlinkSync(exitFile);let runtime,native,tray,timer,stopped=false;
 try{assertInstalledVersion();runtime=await start({dataDirectory:root,background:true,beforeStart:assertInstalledVersion});if(!process.env.WITCHUP_INSTALL_ROOT)writeFileSync(join(root,'service.json'),JSON.stringify({executable:process.execPath,args:[fileURLToPath(new URL('./launch.mjs',import.meta.url)),'--background-only']}));
  native=await bindNative(runtime,{dataDirectory:root,openRecovery:async directory=>{const child=await startBackground({dataDirectory:directory,initialOpen:true});return {runtime:child.runtime,workbench:{context:child.context,page:{bringToFront:()=>child.open()}}};}});
  tray=await trayFactory();const open=async(path='/')=>{if(!path.startsWith('/')||path.startsWith('//'))throw Error('INVALID_LOCAL_URL');await openBrowser(runtime.origin+path);};
  const stop=async({explicit=false}={})=>{if(stopped)return;stopped=true;if(explicit)writeFileSync(exitFile,'User explicitly quit Witchup');clearInterval(timer);await native?.close();await tray?.close();await runtime.stop();await lease.close();};
  const sync=synchronize??(async()=>{const {flushAllReports}=await import('../cli/dist/outbox-worker.js');return flushAllReports({directory:agentDirectory(process.env),dataDirectory:root});});let syncing=false;const drain=async()=>{if(syncing||stopped)return;syncing=true;try{await sync();}catch{}finally{syncing=false;}};void drain();timer=setInterval(()=>void drain(),30000);timer.unref();
  tray.on('open',()=>void open().catch(()=>{}));tray.on('settings',()=>void open('/?settings=1').catch(()=>{}));tray.on('quit',()=>void (async()=>{const status=await native.control?.('status');if(status?.active_executions&&!await confirmQuit())return;await stop({explicit:true});})().catch(()=>{}));
  void lease.closed?.then(()=>stop());runtime.child.once('exit',()=>void stop());if(initialOpen)await open();return {origin:runtime.origin,runtime,context:native,open,stop};
 }catch(error){clearInterval(timer);await native?.close().catch(()=>{});await tray?.close().catch(()=>{});await runtime?.stop().catch(()=>{});await lease?.close();throw error;}
}

export async function startBackgroundSession({start=startBackground,manage,...options}){
 return startDesktopSession({dataDirectory:options.dataDirectory,start:({dataDirectory})=>start({...options,dataDirectory}),open:async()=>null,...(manage?{manage}:{})});
}
