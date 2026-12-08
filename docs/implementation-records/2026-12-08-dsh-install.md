# AICOLLABORATION-005 DSH 安装与上下文读取

提供可重复安装且保留既有不同内容的 skill 安装入口，支持个人与明确工作区目标。WITCHUP_CLI 定位 Node CLI，WITCHUP_AGENT_DIR 可隔离 profile 而不改变客户端自身的配置目录。profile 根校验使用真实路径核对，避免不必要地遍历受限父目录，并保留对重解析点的拒绝。

DSH 0.2.2-rc.5 在真实 headless 会话中加载安装的 skill，通过独立 dsh profile 执行 status 和指定票 context，实际返回正确 project、session、ticket、Instructions v1 和关联 Spec v1。回读票据仍为 todo，证明读取没有隐式认领或开始。证据为 experiments/dev-external-agents/dsh-read.json，包含脱敏结果和凭据扫描。

默认 workspace-write 沙箱下首次验收遇到父目录与嵌套 PowerShell 限制。在修复父目录遍历后，用户明确批准仅隔离测试会话使用现有完整权限预设，最终真实验收成功。运行权限条件写入接入指南；安装器与 skill 不修改用户全局安全配置。

DSH 安装测试与 profile 回归共 7 项通过，CLI 类型检查和构建通过。真实 DSH 读取测试 1 项通过。完整任务执行由下一张子票验收。
