import {startRuntime,openWorkbench,prepareWorkbench} from './runtime.mjs';
import {readConfig} from '../api/dist/config.js';
import {startupGuidance} from './guidance.mjs';
import {startDesktopSession} from './upgrade-recovery.mjs';

let runtime,workbench;
try {
  const session=await startDesktopSession({dataDirectory:readConfig(process.env).dataDirectory,start:startRuntime,open:openWorkbench,prepare:prepareWorkbench});
  if(!session.cancelled){
  runtime=session.runtime;workbench=session.workbench;
  const finish=async()=>{await workbench.context.close().catch(()=>{});await runtime.stop();};
  process.once('SIGINT',()=>void finish());process.once('SIGTERM',()=>void finish());
  await new Promise(resolve=>workbench.context.once('close',resolve));
  await runtime.stop();
  }
}catch(error) {
  await workbench?.context.close().catch(()=>{});await runtime?.stop();
  process.stderr.write(startupGuidance(error)+'\n');
  process.exitCode=1;
}
