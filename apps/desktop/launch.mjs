import {startRuntime,openWorkbench} from './runtime.mjs';
import {readConfig} from '../api/dist/config.js';
import {startupGuidance} from './guidance.mjs';

let runtime,workbench;
try {
  runtime=await startRuntime({dataDirectory:readConfig(process.env).dataDirectory});
  workbench=await openWorkbench(runtime,{dataDirectory:readConfig(process.env).dataDirectory});
  const finish=async()=>{await workbench.context.close().catch(()=>{});await runtime.stop();};
  process.once('SIGINT',()=>void finish());process.once('SIGTERM',()=>void finish());
  await new Promise(resolve=>workbench.context.once('close',resolve));
  await runtime.stop();
}catch(error) {
  await workbench?.context.close().catch(()=>{});await runtime?.stop();
  process.stderr.write(startupGuidance(error)+'\n');
  process.exitCode=1;
}
