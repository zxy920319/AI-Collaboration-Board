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
}catch(error) {
  await workbench?.context.close().catch(()=>{});await runtime?.stop();
  const reasons={TOKEN_PEPPER_MISSING:'原本机登录密钥缺失，请保留原数据和密钥，不要反复重建。',INVALID_TOKEN_PEPPER:'原本机登录密钥格式不正确，数据升级未提交。',OS_SECRET_STORE_UNAVAILABLE:'无法读取本机系统保护的密钥，请使用原 Windows 用户环境。',BACKUP_SPACE_REQUIRED:'升级所需磁盘空间不足，请释放空间后重试。',UPGRADE_RETENTION_LIMIT:'已保留五份升级前恢复点，请先管理原有恢复点。',UNSUPPORTED_SCHEMA:'数据来自更新版本，请使用匹配或更新的应用。',LOCAL_UPGRADE_TIMEOUT:'升级检查超过等待时限，请保留原数据和恢复点后重试。'};
  process.stderr.write((reasons[error?.message]??'无法启动工作台。请确认 Microsoft Edge / Chrome 可用、应用没有重复启动，以及本机数据目录可访问。')+'\n');
  process.exitCode=1;
}
