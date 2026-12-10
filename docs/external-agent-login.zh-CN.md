# 本地 AI 一次配置与自动会话绑定

> 新版 Codex CLI 默认入口：Witchup 设置 → Codex CLI → 一次连接全部当前及未来项目；复用本机已有模型登录。以下显式 profile 流程为旧版本及兼容接入保留，不是新版普通用户必做步骤。

使用此版本的 Witchup；CLI 可使用发行包内的 Node，无需另装运行时。运行后，数据目录会生成不含凭据的 bridge.json。

1. 在项目「AI 接入／协作身份与凭据」添加本地 AI 工具身份，例如 Codex 本地 AI。
2. 为该项目签发工具凭据，选择 read 及实际需要的规划、认领、开始和上报权限。新授权默认持续有效，可随时撤销。无需登记外部 session，也无需签发会话凭据。
3. 在发行包解压目录打开自己的 PowerShell，执行下面的 login，在隐藏输入中粘贴 **工具凭据**（acb_ 开头）。验证成功后才替换保存的配置；失败或取消保留原配置。
4. 运行 status 核对 agent、project、session 和 scopes。此后所有新会话和进程重启复用同一个 profile，无需再次登录或手动配对。

```powershell
.\runtime\node.exe .\apps\cli\dist\main.js --profile codex-local login
.\runtime\node.exe .\apps\cli\dist\main.js --profile codex-local status
```

仓库开发环境用 `node apps/cli/dist/main.js` 替代上述运行时及入口路径。`witchup` 命令只有在另行配置到 PATH 后才能直接使用，发行包不要求这一步。

CLI 自动读取 WITCHUP_SESSION_ID、CODEX_THREAD_ID、CLAUDE_CODE_SESSION_ID、GEMINI_SESSION_ID 或 DSH_SESSION_ID 来隔离会话。没有原生会话 ID 时，自动复用 profile 默认绑定，仍无需手工衔接，但这些调用共用会话审计记录。多项目授权通过 WITCHUP_PROJECT 选择项目，单项目自动选择。

CLI 默认从当前用户本地应用数据目录下的 witchup/data 发现服务；自定义数据目录可设置 WITCHUP_DATA_DIR。凭据及身份以一个原子替换的 DPAPI 文件保存在 witchup/agent 下各自的 profile 目录中。已有旧安装继续使用原数据与 profile 目录，不自动搬移。每次命令都重新验证服务实例和会话权限。同一 Windows 用户是凭据存储的信任边界。

独立测试或隔离配置可用 WITCHUP_AGENT_DIR 指定 profile 存储目录。WITCHUP_CLI 指向构建后的 CLI 入口文件。模型仅使用 profile 名称和这些路径，owner 负责登录。

## DeepSeek Harness skill

执行 `npm run agent:install -- dsh` 安装到个人 skill 目录，或 `npm run agent:install -- dsh <workspace>` 安装到指定工作区。启动 DSH 后明确调用 witchup，并指定叶子任务 UUID。安装器保留已有不同内容，重复安装同一版本可安全重试。

本机 DSH 0.2.2-rc.5 的 workspace-write 沙箱会拒绝 CLI 内嵌 PowerShell 子进程。真实读取验收使用了用户明确批准的隔离完整权限会话。日常使用需要 owner 核对运行权限；skill 不会自行更改沙箱设置。

## Google Antigravity skill

执行 `npm run agent:install -- antigravity <workspace>` 安装工作区 skill。owner 为该本地 AI 配置一次 antigravity profile，后续会话复用，在本机客户端明确调用 witchup 并指定任务 UUID。原有不同内容仍受安装器保护。CLI 的 WITCHUP_CLI、WITCHUP_DATA_DIR 与可选 WITCHUP_AGENT_DIR 应由该客户端的启动环境继承。

Antigravity headless 验收应使用 `--output-format json`，同时核对 `denied_actions`、stderr 和服务端结果。本机 1.5.26 曾因命令权限软拒绝而 exit 0、正文为空。owner 可按[官方 headless 文档](https://antigravity.google/docs/cli/headless/)为本会话设置限定 CLI 的权限规则；Windows 命令规则需要匹配完整命令行，保留已有 ask/deny，不应以退出码代替完成证明。本轮验收使用会话级 `--settings`，未改持久配置。

## Claude Code 项目 skill

执行 `npm run agent:install -- claude <workspace>` 安装到 `.claude/skills/witchup/SKILL.md`，在 Claude Code 中使用 `/witchup` 并明确任务 UUID。owner 为本地 Claude Code 登录一次 claude profile，后续会话复用；重复安装同内容可重试，不同内容保留。使用同一份协议指引，读取或安装不会自动认领和启动任务。

用户于 2026-12-08 明确豁免 Claude Code 真实客户端验收，且无安装计划。此接入仅交付 skill、CLI 接口与真实临时 API 上的自动化验证，不表示本机已安装、登录或运行 Claude Code。

撤销 session 凭据后，status 返回 401。工具父凭据现在用于一次性 CLI 配置，自动派生的会话凭据仍受当前项目授权约束；旧 session-only profile 保持兼容。服务未运行、发现文件过期或发生重定向时返回 BRIDGE_NOT_RUNNING。CLI 输出 JSON 结果，错误摘要写入 stderr。

## 指定票据执行

命令统一使用 `node apps/cli/dist/main.js --profile <name>` 前缀。先调用 `context <ticket UUID>` 阅读完整要求，再 `claim <ticket UUID>`，重新调用 context 核对认领后的快照。使用 `start <ticket UUID> --host <host> --workspace <workspace> --checks <summary>` 启动 general 逻辑工作区，code 票使用 `start <ticket UUID> --from-file report.json`，文件包含完整 workspace_report 对象。

start 成功返回 execution UUID。用 `progress <execution UUID> --from-file progress.json` 上报有意义进展，文件含 summary 及可选 next_step、evidence。用 `complete <execution UUID> --from-file completion.json` 提交 summary、acceptance_results、result 及可选 review_requested，内容遵循当前 API 契约。CLI 从本 profile 的加密状态补充快照、epoch 和 ETag，拒绝业务输入覆盖协议字段。每次进程退出后保留票据与 execution 映射，完成成功后以 API 返回状态为准。

项目登记与读取身份不会启动模型或任务执行。各工具 skill 安装及真实工具任务验收由对应子票交付。

## 阻塞、确认与重试

用 `block <execution UUID> --from-file block.json` 登记 reason、unblock_condition 和 next_step。要求改变后重新调用 context 阅读当前要求，再显式调用 `instruction-ack <project UUID> --revision <revision> --sha256 <hash>` 确认实际阅读的项目指令，并以 `ack <execution UUID> --from-file report.json` 确认执行快照及工作区报告。随后用 `resume <execution UUID>` 恢复执行。

每个写请求先将完整操作、原键及 ETag 加密落盘。429 按 Retry-After 原键重试一次；412 刷新 context 后返回冲突，用户再次决定。未知送达或服务端错误保留待确认操作，使用 `retry` 原样重放；未对账前同一 profile 的新写操作会被拒绝。profile 被撤销时先由 owner 核对原业务结果，再处理新的登录和授权。服务离线应报告“本地完成、平台待同步”，以服务端回读状态确认最终结果。

为每个本地 AI 配置一次 WITCHUP_PROFILE，值为 owner 已登录的 profile 名称，例如 dsh。后续所有会话沿用该配置，不逐 session 创建 profile。共享 skill 使用该变量，未设置时停止。同一工作区可以同时安装 DSH 与 Antigravity，共用同一协议 skill。Windows 发行目录内包含 runtime/node.exe、apps/cli/dist/main.js 和 integrations/install-skill.mjs，可用随包 Node 运行登录和安装。


## 登录存储故障

login/status 的 PROFILE_STORAGE_DENIED 表示当前终端无权写入 profile 目录（包括只读沙箱）；PROFILE_STORAGE_UNAVAILABLE 表示路径不可用，PROFILE_STORAGE_FULL 表示磁盘空间不足。CLI 不打印原始异常中的路径或凭据。先在自己的普通 PowerShell 核对运行环境及 WITCHUP_AGENT_DIR；需要自定义位置时选择长期保留、允许本地 AI 访问的目录，并让以后启动的 AI 继承同一配置。不要把每个新会话配置为不同 profile。


### 解压位置运行时受限

2026-12-08 用户实测：同一 CLI、同一 profile，解压目录的 runtime/node.exe 返回 EPERM 并无法确认监听服务，而系统 Node 和已安装版本目录的随包 Node 均通过服务、DPAPI 和 profile 写入诊断。系统策略根因尚未证实，不把此情况误判成 token 无效，也不要求用管理员权限扩大目录授权。

已安装系统 Node 时，在原程序目录改用下面的前缀即可；既有 profile 无需重建：

```powershell
node .\apps\cli\dist\main.js --profile codex-local login
node .\apps\cli\dist\main.js --profile codex-local status
```

未安装系统 Node 时，可从已安装版本目录使用其 runtime/node.exe 与 apps/cli/dist/main.js。不要把本轮用户成功登录扩大解释为所有解压路径均已验证。


## Codex CLI 队列核对

新版自动连接支持 `outbox <TICKET_UUID>` 查看本会话该票的原始排队事实、幂等键和冲突原因。用户核对后，`outbox-resolve <TICKET_UUID> --from-file <JSON>` 记录 `{ "key": "原键", "disposition": "archive", "reason": "明确处理理由" }`，保留原事实并解除该项对后续报告的阻挡；`retry_original` 按原键和原上下文再次对账，不允许覆盖新要求。明确撤销/拒绝后后台停止该绑定自动重试，授权变化后才重新核对。

全局“已连接”需要已检测并登录的独立 Codex 和真实 Witchup CLI 只读调用通过。仅写入授权文件显示“授权已保存，尚未验证”。已有运行中的 Codex 聊天是否允许本机 CLI 访问还受其自身沙箱政策约束；拒绝时应保留真实失败，不关闭沙箱或开放凭据目录。首次模型登录由 `codex login` 发起，不能仅打开设备授权网页而没有设备码。

## Headless 项目管理

通过一次连接和获授权会话，可在关闭全部网页时使用项目管理命令。已安装版本需要包含本节对应的 management 能力。先用能力查询核对当前授权。

```powershell
witchup manage <project UUID> --capabilities
witchup manage <project UUID> --from-file operation.json
witchup manage <project UUID> --retry
```

旧版显式 profile 仍可使用 `node apps/cli/dist/main.js --profile codex-local manage <project UUID> --from-file operation.json`。文件不保存任何凭据。

读取请求形如 `{"operation":"spec.list","query":{"limit":"100","include_archived":"true"}}`。结果保留 data、page 与 next_cursor，后续请求用 query.cursor 翻页。新建草稿使用 `{"operation":"spec.create","body":{"title":"需求","body":"已确认内容"},"reason":"用户要求记录规格"}`。修改使用上次读取的对象 id、etag、body 和 reason。发布使用当前 etag 以及 body.change_note，发布后自动读回该修订。

操作目录覆盖 project、node、ticket、instruction、spec、reference、retrospective、candidate、tools、activity 与 progress。适用对象通过 update 的 archived 字段归档或恢复。任务的认领、启动、进度、完成与 Git 集成继续使用正式生命周期命令。引用本机文件继续要求有效目录授权。

plan:write 可组织项目元数据、看板与任务，维护参考资料和文档草稿，发布 Spec，并从已经批准的改进候选生成关联任务。Instructions 发布另需 instruction:publish。受托审批与落实记录另需 review:write，必须附当前候选版本和决定回执，审计保留实际审批者。新项目创建需全项目连接上的 project:create。设置页可勾选并保存这三项权限，撤回即时作用于旧会话。已有连接和旧 profile 的有效授权可复用。

写请求在发出前以 DPAPI 保存操作、目标对象、版本和幂等键。送达未知时用 --retry 原键对账；确认原写入成功后回读对象。delivery_confirmed 表示服务已确认原写入，readback_matches 表示回读仍为该版本。其他会话已推进对象时，两者分别如实返回。版本冲突必须重读后决定，权限拒绝需处理授权，禁止盲目覆盖或换键重复创建。
