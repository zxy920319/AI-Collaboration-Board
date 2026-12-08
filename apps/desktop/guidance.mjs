// Startup may fail before the private locale can be read. Both languages remain available.
const reasons={
 LOCAL_WORKBENCH_BUSY:['这份数据已有工作台正在运行，请返回原窗口或关闭后重试。','A workbench is already using this data. Return to its window or close it before retrying.'],
 TOKEN_PEPPER_MISSING:['原本机登录密钥缺失，请保留原数据和密钥，不要反复重建。','The original local sign-in key is missing. Keep the original data and key; do not repeatedly recreate them.'],
 INVALID_TOKEN_PEPPER:['原本机登录密钥格式不正确，数据升级未提交。','The original local sign-in key format is invalid. No data upgrade was committed.'],
 OS_SECRET_STORE_UNAVAILABLE:['无法读取本机系统保护的密钥，请使用原 Windows 用户环境。','Cannot read the system-protected local key. Use the original Windows user environment.'],
 BACKUP_SPACE_REQUIRED:['升级所需磁盘空间不足，请释放空间后重试。','Insufficient disk space for the upgrade. Free space and retry.'],
 UPGRADE_RETENTION_LIMIT:['已保留五份升级前恢复点。可在原生管理窗口显式归档保留后重试。','Five pre-upgrade recovery points are retained. Explicitly archive a point in the native management window, then retry.'],
 UPGRADE_RECOVERY_BUSY:['另一个启动或恢复点管理操作正在进行，请关闭对应窗口后重试。','Another startup or recovery-point management operation is active. Close that window and retry.'],
 UPGRADE_RECOVERY_LOCK_INVALID:['恢复管理锁文件无法验证，已保留原件，请人工检查，不要删除业务数据。','The recovery management lock file could not be verified. Original material is kept. Review it manually without deleting business data.'],
 UNSUPPORTED_SCHEMA:['数据来自更新版本，请使用匹配或更新的应用。','Data comes from a newer application version. Use a matching or newer application.'],
 LOCAL_UPGRADE_TIMEOUT:['升级检查超过等待时限，请保留原数据和恢复点后重试。','Upgrade checks timed out. Keep the original data and recovery points before retrying.']
};
const fallback=['无法启动工作台。请确认 Microsoft Edge / Chrome 可用、应用没有重复启动，以及本机数据目录可访问。','Unable to start the workbench. Check that Microsoft Edge / Chrome is available, the application is not already running and its local data directory is accessible.'];
export function startupGuidance(error){return (Object.hasOwn(reasons,error?.message)?reasons[error.message]:fallback).join('\n');}
