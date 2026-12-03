import {startRuntime,openWorkbench} from './runtime.mjs';
import {readConfig} from '../api/dist/config.js';

let runtime,workbench;
try {
  runtime=await startRuntime({dataDirectory:readConfig(process.env).dataDirectory});
  workbench=await openWorkbench(runtime,{dataDirectory:readConfig(process.env).dataDirectory});
  const finish=async()=>{await workbench.context.close().catch(()=>{});await runtime.stop();};
  process.once('SIGINT',()=>void finish());process.once('SIGTERM',()=>void finish());
  await new Promise(resolve=>workbench.context.once('close',resolve));
  await runtime.stop();
}catch {
  await workbench?.context.close().catch(()=>{});await runtime?.stop();
  process.stderr.write('无法启动工作台。请确认 Microsoft Edge / Chrome 可用、应用没有重复启动，以及本机数据目录可访问。\n');
  process.exitCode=1;
}
