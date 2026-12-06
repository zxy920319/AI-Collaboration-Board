// Startup may fail before the private locale can be read. Both languages remain available.
const reasons={
 TOKEN_PEPPER_MISSING:['原本机登录密钥缺失，请保留原数据和密钥，不要反复重建。','The original local sign-in key is missing. Keep the original data and key; do not repeatedly recreate them.'],
 INVALID_TOKEN_PEPPER:['原本机登录密钥格式不正确，数据升级未提交。','The original local sign-in key format is invalid. No data upgrade was committed.'],
 OS_SECRET_STORE_UNAVAILABLE:['无法读取本机系统保护的密钥，请使用原 Windows 用户环境。','Cannot read the system-protected local key. Use the original Windows user environment.'],
 BACKUP_SPACE_REQUIRED:['升级所需磁盘空间不足，请释放空间后重试。','Insufficient disk space for the upgrade. Free space and retry.'],
 UPGRADE_RETENTION_LIMIT:['已保留五份升级前恢复点，请先管理原有恢复点。','Five pre-upgrade recovery points are retained. Manage existing recovery points first.'],
 UNSUPPORTED_SCHEMA:['数据来自更新版本，请使用匹配或更新的应用。','Data comes from a newer application version. Use a matching or newer application.'],
 LOCAL_UPGRADE_TIMEOUT:['升级检查超过等待时限，请保留原数据和恢复点后重试。','Upgrade checks timed out. Keep the original data and recovery points before retrying.']
};
const fallback=['无法启动工作台。请确认 Microsoft Edge / Chrome 可用、应用没有重复启动，以及本机数据目录可访问。','Unable to start the workbench. Check that Microsoft Edge / Chrome is available, the application is not already running and its local data directory is accessible.'];
export function startupGuidance(error){return (Object.hasOwn(reasons,error?.message)?reasons[error.message]:fallback).join('\n');}
