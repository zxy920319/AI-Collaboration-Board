# AICOLLABORATION-002 外部会话登录与身份核对

## 执行范围

本票交付 external 会话登记、具名会话身份读取、Windows CLI login/status、profile 隔离和回环实例发现。基线为 6c3488b5c313293fb293f9b6501354f23efec4e9，启动时 main 分支及工作区 clean，无前置依赖。按项目 Instructions v1、外部参与者 Spec v1 和本票五项强制验收实施。

## 验收证据

1. external 登记后为 unbound，thread 为空，provider_auth 为 unknown，各对话能力为 false 并显示 EXTERNAL_PARTICIPANT。禁止 external 配置 link_only 或原生目录授权。API 和中英文表单测试通过。
2. whoami 返回当前会话的 agent、project、session、scopes、有效过期时间和 contract_version 0.14。父令牌返回 409，owner cookie 单独访问返回 403，撤销后返回 401。响应不含凭据。契约操作总数为 143。
3. owner 的交互输入不回显，Enter 与取消均恢复终端。凭据及身份一同 DPAPI 加密后原子替换；失败重登保留原身份。两个 profile 分别登录真实临时 API，公开 CLI status 返回各自会话。并发命令拒绝同时改写同一 profile。
4. 临时 API 的实际 Windows 监听进程和进程启动时间参与发现校验。替换 bridge 后旧清理不会删除新记录；陈旧 pid 被拒绝。HTTP 重定向目标收到的请求数为零。fixture 运行及退出清理均使用独立临时目录。
5. external 位于首项或列表全为 external 时从内嵌会话选择排除。身份、指派和确认列表仍保留 external。撤销一个 profile 后另一个仍可访问。external 逻辑导出导入后 provider 保留，恢复态 inactive/unbound。旧导出、Codex 与桌面回归通过。

## 检查结果

- npm run check 在具备本机端口、DPAPI 和 Windows junction 权限的环境中通过，API 423、Web 148、桌面 39、CLI 5 项全部成功，文档审计及类型和构建检查成功。
- 最后补充隐藏交互输入测试后重新运行 CLI 测试，6 项全部成功；再次运行类型检查和 CLI/Web 构建成功。
- 初次完整检查在沙箱中遇到既有 junction 测试 EPERM 和本机端口权限限制，在获准的沙箱外重跑后通过。
- 运行导出 schema 同步核对和 git diff --check，通过。

## 交付状态

当前成果为本地源码、构建产物和自动化验收。用户现有工作台进程继续运行启动时的版本，尚未重启部署该新版本。三款真实 AI 工具的 skill 接入和任务闭环分别由后续子票验收。完成记录独立于合并、部署及 provider 运行状态。
