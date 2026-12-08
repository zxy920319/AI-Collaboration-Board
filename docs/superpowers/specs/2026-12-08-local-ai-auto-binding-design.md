# 本地 AI 一次授权与自动会话绑定

用户要求配置本地 AI 一次，此后新 session、命令及进程重启均能 headless 调用，无需手动配对，并移除相关手动界面。

采用现有 AI token 作为长期授权，CLI 使用系统加密存储保存，调用新增 `/local/agent/bind` 自动取得当前会话凭证。保留现有项目 grants、禁用、撤销、会话隔离和审计。直接放开父 token 的所有写操作会丢失会话归属；取消认证则不符合现有权限边界，因此均不采用。

绑定按 AI、项目、客户端会话键稳定复用，服务端在事务内创建，原生会话键仅存哈希。CLI 读取 `WITCHUP_SESSION_ID`、`CODEX_THREAD_ID`、`CLAUDE_CODE_SESSION_ID`、`GEMINI_SESSION_ID`、`DSH_SESSION_ID`；不可用时自动使用 profile 默认绑定，不要求手工设置。多个项目 grants 可用 `WITCHUP_PROJECT` 选择；单项目自动选择。

新 AI token 默认持续有效（存储用 9999 年到期表示），可显式设置短期有效期；不延长旧 token。自动会话凭证最多 30 天，可自动续期，但显式撤销的凭证不自动复活。旧 session profile 保持兼容。不同会话的 CLI 操作状态分别存储，避免 pending 重试串线。

移除身份面板的手动注册会话、会话凭证签发和会话凭证管理表单；保留自动出现的会话记录、AI 授权与撤销。内嵌 Codex 保留“新建应用内对话”入口及原有连接管理；该入口不提供外部 session 登记或会话凭据操作。

验证覆盖自动绑定复用/隔离、真实写入审计、授权边界、撤销与过期、服务重启、CLI 加密与进程复用、旧 profile，以及界面入口清理。
