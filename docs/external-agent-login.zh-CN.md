# 外部会话登录与身份核对

在 Windows 上使用 Node.js 24 或 26，先在仓库执行 `npm run build`。看板须运行此版本的本地应用，监听成功后会在数据目录生成不含凭据的 bridge.json。

1. 在项目「协作身份与凭据」添加工具身份，登记 session 时选择「外部参与者」。
2. 为该项目签发带 read 权限的工具父凭据，再为每个独立 session 签发会话凭据。
3. owner 在自己的交互终端执行 `node apps/cli/dist/main.js --profile dsh login`，在隐藏输入提示中粘贴该 session 的凭据。登录验证通过后才启用新凭据。取消或验证失败会保留原登录。
4. 执行 `node apps/cli/dist/main.js --profile dsh status`，核对返回的 agent、project、session、scopes 和过期时间。另一会话应使用另一个 profile 名称。

CLI 默认从当前用户本地应用数据目录下的 AI-Collaboration-Board/data 发现服务；自定义数据目录可设置 ACB_DATA_DIR。凭据及身份以一个原子替换的 DPAPI 文件保存在 AI-Collaboration-Board/agent 下各自的 profile 目录中。每次命令都重新验证服务实例和会话权限。同一 Windows 用户是凭据存储的信任边界。

独立测试或隔离配置可用 ACB_AGENT_DIR 指定 profile 存储目录。ACB_CLI 指向构建后的 CLI 入口文件。模型仅使用 profile 名称和这些路径，owner 负责登录。

## DeepSeek Harness skill

执行 `npm run agent:install -- dsh` 安装到个人 skill 目录，或 `npm run agent:install -- dsh <workspace>` 安装到指定工作区。启动 DSH 后明确调用 acb-collaboration，并指定叶子任务 UUID。安装器保留已有不同内容，重复安装同一版本可安全重试。

本机 DSH 0.2.2-rc.5 的 workspace-write 沙箱会拒绝 CLI 内嵌 PowerShell 子进程。真实读取验收使用了用户明确批准的隔离完整权限会话。日常使用需要 owner 核对运行权限；skill 不会自行更改沙箱设置。

## Google Antigravity skill

执行 `npm run agent:install -- antigravity <workspace>` 安装工作区 skill。owner 为该会话配置独立 antigravity profile，在本机客户端明确调用 acb-collaboration 并指定任务 UUID。原有不同内容仍受安装器保护。CLI 的 ACB_CLI、ACB_DATA_DIR 与可选 ACB_AGENT_DIR 应由该客户端的启动环境继承。

Antigravity headless 验收应使用 `--output-format json`，同时核对 `denied_actions`、stderr 和服务端结果。本机 1.5.26 曾因命令权限软拒绝而 exit 0、正文为空。owner 可按[官方 headless 文档](https://antigravity.google/docs/cli/headless/)为本会话设置限定 CLI 的权限规则；Windows 命令规则需要匹配完整命令行，保留已有 ask/deny，不应以退出码代替完成证明。本轮验收使用会话级 `--settings`，未改持久配置。

## Claude Code 项目 skill

执行 `npm run agent:install -- claude <workspace>` 安装到 `.claude/skills/acb-collaboration/SKILL.md`，在 Claude Code 中使用 `/acb-collaboration` 并明确任务 UUID。owner 在独立会话中登录 claude profile；重复安装同内容可重试，不同内容保留。使用同一份协议指引，读取或安装不会自动认领和启动任务。

用户于 2026-12-08 明确豁免 Claude Code 真实客户端验收，且无安装计划。此接入仅交付 skill、CLI 接口与真实临时 API 上的自动化验证，不表示本机已安装、登录或运行 Claude Code。

撤销 session 凭据后，status 返回 401。父令牌不能用于 CLI 登录。服务未运行、发现文件过期或发生重定向时返回 BRIDGE_NOT_RUNNING。CLI 输出 JSON 结果，错误摘要写入 stderr。

## 指定票据执行

命令统一使用 `node apps/cli/dist/main.js --profile <name>` 前缀。先调用 `context <ticket UUID>` 阅读完整要求，再 `claim <ticket UUID>`，重新调用 context 核对认领后的快照。使用 `start <ticket UUID> --host <host> --workspace <workspace> --checks <summary>` 启动 general 逻辑工作区，code 票使用 `start <ticket UUID> --from-file report.json`，文件包含完整 workspace_report 对象。

start 成功返回 execution UUID。用 `progress <execution UUID> --from-file progress.json` 上报有意义进展，文件含 summary 及可选 next_step、evidence。用 `complete <execution UUID> --from-file completion.json` 提交 summary、acceptance_results、result 及可选 review_requested，内容遵循当前 API 契约。CLI 从本 profile 的加密状态补充快照、epoch 和 ETag，拒绝业务输入覆盖协议字段。每次进程退出后保留票据与 execution 映射，完成成功后以 API 返回状态为准。

项目登记与读取身份不会启动模型或任务执行。各工具 skill 安装及真实工具任务验收由对应子票交付。

## 阻塞、确认与重试

用 `block <execution UUID> --from-file block.json` 登记 reason、unblock_condition 和 next_step。要求改变后重新调用 context 阅读当前要求，再显式调用 `instruction-ack <project UUID> --revision <revision> --sha256 <hash>` 确认实际阅读的项目指令，并以 `ack <execution UUID> --from-file report.json` 确认执行快照及工作区报告。随后用 `resume <execution UUID>` 恢复执行。

每个写请求先将完整操作、原键及 ETag 加密落盘。429 按 Retry-After 原键重试一次；412 刷新 context 后返回冲突，用户再次决定。未知送达或服务端错误保留待确认操作，使用 `retry` 原样重放；未对账前同一 profile 的新写操作会被拒绝。profile 被撤销时先由 owner 核对原业务结果，再处理新的登录和授权。服务离线应报告“本地完成、平台待同步”，以服务端回读状态确认最终结果。

每个客户端会话必须显式设置 ACB_PROFILE 为 owner 已登录的独立 profile 名称，例如 dsh-review。共享 skill 使用该变量，未设置时停止。同一工作区可以同时安装 DSH 与 Antigravity，共用同一协议 skill。Windows 发行目录内包含 runtime/node.exe、apps/cli/dist/main.js 和 integrations/install-skill.mjs，可用随包 Node 运行登录和安装。
