# 外部 AI 参与者接入设计：DeepSeek Harness（2026-12-07）

状态：待用户批准，未实施。范围：让 DeepSeek Harness（DSH）以**外部参与者**身份使用本平台，不做内嵌对话 provider。

> 本文已过一轮独立 builder 复核；复核提出的 7 个待决问题已在 §6、§10 中以工程决定解决，并将影响验收条件。复核确认的另一条关键事实：**所有写请求必须携带与端口一致的 `Origin: http://127.0.0.1:<port>`**，这条检查发生在 `Authorization` 分支之前（`apps/api/src/local/app.ts` 的 `onRequest`）。

## 1. 意图与为什么

用户已有的产品方向是“使用者同时指导多个外部 AI session”。Codex 走内嵌对话适配器（`docs/2026-12-01-local-session-design.md`、ADR-0008），但协议章（`AI-Collaboration-Board-Docs/docs/04-ai-protocol.md`）本来就定义了另一条更通用的路径：外部工具持受限凭据，自行认领与上报。

DSH 有完整工具链（file/pwsh/MCP/skill），不需要被看板“托管对话”；它需要的是**一个真实身份、一份可执行的协议客户端、一套不把凭据带进聊天的工作方式**。这条路径当天可用，且不触碰 Codex 适配器。

## 2. 目标

1. 项目里可把 DSH 登记为具名 agent，签发只读父令牌与独立 session 凭据。
2. DSH 能完成协议最短闭环：读 context → claim → start → progress/block → complete，并遵守 ETag、幂等键、epoch。
3. 凭据不出现在对话正文、命令参数、命令输出、日志、ticket 文本中。
4. 平台仍然不自主调度：没有自动领票、自动唤醒、后台心跳。

## 3. 非目标

- 不做内嵌对话（ACP/SDK provider）、会话面板、审批、交回发送。
- 不做 MCP server，不扩展工具同步/readiness。
- 不改 Codex 适配器的行为、版本锁或沙箱策略。
- 不放开 `adapters` 枚举，不把外部参与者纳入工具门槛。
- 不提供无人值守调度、定时领票。

## 4. 已核实的约束

- 写入必须有 session 凭据：`agents.ts` 中 `if(write&&!session)throw FORBIDDEN`，父令牌只能读。
- 业务写需要 UUID `Idempotency-Key`；状态命令需对象强 `If-Match`（缺失 428、过期 412）；`progress` 刻意不需要 `If-Match`；规划写需要 `X-Planning-Reason`（percent-encoded ≤2000 字节）。
- 写请求必须带 `Origin: http://127.0.0.1:<port>`，否则 403 `INVALID_ORIGIN`；`Host` 必须一致。
- 限流：每 agent 读 120/分钟、写 30/分钟，429 带 `Retry-After: 60`。
- 令牌明文只返回一次；重放返回 `token_secret=null`。
- 本地 bridge 端口由 `PORT=0` 随机分配，origin 只存在于 launcher 内存（`apps/desktop/runtime.mjs`），外部进程无法发现。
- **没有任何让 agent 自述身份或看到自身 session_id 的端点**：父令牌不能读 `/projects/{id}/sessions`，`/sessions/*` 只放行 `tool-reports` 与 `capabilities`（后者还需已知 id）。`GET /local/app` 只对 owner。
- 会话只有 `codex | link_only`；`provider_auth` 枚举是 `unknown|authenticated|auth_required|expired`；UI 新建会话硬编码 `provider:'codex'`。
- `adapters` 枚举 `codex|link_only`、`maxItems:2`；`external` 不在其中意味着永远不会触发 `TOOLS_NOT_READY` 门槛。
- 凭据加密走 PowerShell DPAPI（`secrets.ts` 的 `dpapi()` 是模块私有）；`secureDataDirectory` 会拒绝非空且无标记的数据目录。

## 5. 方案与取舍

| 方案 | 做法 | 结论 |
|---|---|---|
| A1 纯 skill + 环境变量 | skill 教 DSH 用 `Invoke-RestMethod` 手写全部请求 | 零代码，但 ETag/幂等/429 全靠模型临场发挥，凭据易被 echo；否决 |
| **A2 skill + `acb` CLI（采用）** | 新增无依赖 Node CLI 封装协议；skill 只教它调命令 | 把容易错的部分固化成代码，凭据只存 DPAPI 文件；多一个 app 与测试 |
| A3 MCP server | 看板能力做成 MCP 工具 | 体验最好，但要引 MCP 协议面与权限面；本期不做 |

## 6. 设计

### 6.1 会话类型 `external`

- `SessionCreate` / `CollaborationSession` 的 `provider` 枚举增加 `external`；`binding_mode` 仍只接受 `managed`，创建后即 `unbound`。
- `external` 会话：`thread_id:null`、`capabilities` 全 false、`capabilities.unavailable_reason:'EXTERNAL_PARTICIPANT'`。
- `provider_auth` 保持 `unknown`，**不扩展枚举**：`unknown` 不撒谎（它表示未评估），语义由 `unavailable_reason` 承载；扩枚举会连带改 UI 分支、导出 schema 与文档，收益不足。
- `projection.bind()` 对非 codex 的拒绝保持不变；`external` 永无受管对话。
- Web：
  - `identities.js` 的 `session-new` 增加 provider 选择（`Codex 受管对话` / `外部参与者`），并加两项 locale 文案。
  - 会话面板（`conversations.js`）**过滤掉 `external`**，避免它被 `sessions[0]` 自动选中并弹能力错误。
  - 身份面板、执行归属下拉（`executions.js`、`lifecycle.js`）、instruction ack 列表**保留** `external`：owner 仍需把它指派/停止/撤销，外部参与者也要能 ack published instruction。
- `adapters` 枚举**不**加入 `external`：外部参与者永不工具门槛。这是刻意决定，写进文档，避免实现者“补全枚举”后陷入无 readiness 命令可用的死路。

### 6.2 自述身份路由 `GET /local/agent/whoami`

新增唯一的 agent 可见身份端点，**只接受 session 凭据**（父令牌返回 409 `SESSION_CREDENTIAL_REQUIRED`）：

```
{ contract_version: "0.14",
  agent:   { id, name },
  project: { id, key, name },
  session: { id, binding_mode, capabilities },
  scopes:  ["read","claim","execution:start",...],
  credential: { expires_at } }
```

- 实现点：`agents.ts` 的 `authorizeRead` 增加该路径分支（要求 session）；响应不落任何秘密。
- 它同时解决两件事：CLI 无需 owner 手抄 session id；协议版本漂移可被检测。
- 契约涟漪（见 §6.6）：openapi、协议章路由表、操作计数、package manifest、导出 schema 不需要改（该 schema 不在导出图内）。

### 6.3 bridge 发现文件

- 在 `app.listen` **成功之后**原子写入 `<dataDirectory>/bridge.json`：`{protocol:'acb-local/1', origin, pid, started_at}`；在现有 `onClose` 钩子里删除。不写在 `ready` 阶段（那时端口还不存在）。
- 内容不含秘密；`dataDirectory` 已由 `secureDataDirectory` 收口 ACL。
- 测试：写入/删除/陈旧覆盖；CLI 读到过期 origin 时以 `BRIDGE_NOT_RUNNING` 失败，不静默改连。

### 6.4 `acb` CLI（`apps/cli`，workspace `@collaboration/agent-cli`）

- 无第三方运行时依赖，TS + `tsc`，测试用 `node --test`，与 api 一致。
- **文件位置在板子的数据目录之外**：`%LOCALAPPDATA%\AI-Collaboration-Board\agent\`（`credential.dpapi`、`state.json`）。理由：`secureDataDirectory` 会拒绝非空未标记目录，且每个隔离恢复的 runtime 各有自己的 data 目录。
- 定位板子：`ACB_DATA_DIR`，缺省 `%LOCALAPPDATA%\AI-Collaboration-Board\data`（与 `config.ts` 同规则）；读 `bridge.json` 并校验 `protocol`。
- 每个请求自动带 `Origin: <origin>`；写请求带 `Authorization: Bearer <session credential>`、`Idempotency-Key`、必要时 `If-Match`。
- **登录由 owner 在自己终端交互完成**，不接受命令行参数传密文：`acb login` 从 stdin 无回显读取 `acs_…`，DPAPI 落盘，随后调用 whoami 校验并记录身份。skill 明令禁止模型执行 login 或任何含 `acs_` 的命令。
- 状态缓存 `state.json`：每张票的 `snapshot_id` / ticket `etag` / `assignment_epoch` / `execution_id`，写命令自动取用。
- 命令（首版）：`status`、`context <ticket>`、`claim <ticket>`、`start <ticket> --host --workspace --checks [--from-file]`、`progress <execution>`、`block <execution>`、`complete <execution> --from-file`、`get <path>`（只读白名单前缀）。
- `start` 的 `workspace_report` 由调用方给：v1 验收只用 **general 票**，默认 `workspace_mode:'logical'`；`code` 票要求 owner 提供完整报告文件（含 repository 身份、branch、base commit、dirty、依赖证据），CLI 不探测 git、不猜。
- 失败处置：412 → 重取 context 并提示重试（不自动改写业务）；429 → 按 `Retry-After` 退避后**原键**重试；401/403 → 直说；409 业务码原样透出。
- stdout 只放 JSON，stderr 放人读摘要；错误统一 `{code,status,request_id}` + 非零退出码。

### 6.5 DSH skill `acb-collaboration`

- 源文件在仓库 `integrations/dsh/acb-collaboration/SKILL.md`（YAML frontmatter：`name`、`description`），安装方式为复制到 `%USERPROFILE%\.agents\skills\`，提供一个 npm script 减少手抄。
- 用 `ACB_CLI` 环境变量定位 CLI 入口，不写死机器路径。
- 内容：何时使用；`status → context → claim → start → progress → complete` 命令序列；失败码语义（`CONTEXT_STALE`/`ASSIGNMENT_CHANGED`/`WORKSPACE_BUSY`/`STALE_ETAG`）；纪律条款（永不打印或传递凭据、不使用 login、不自行扩大 scope、Done≠已合并/已部署、不自动领票、平台不可用时报告“本地完成、平台待同步”）。

### 6.6 契约与文档同步（必须一次做完）

| 改动 | 文件 |
|---|---|
| provider 枚举 + 会话创建校验 | `apps/api/src/local/schemas.ts`、`sessions.ts` |
| whoami 路由 + 权限分支 | `apps/api/src/local/sessions.ts`（或新 `local/agent-identity.ts`）、`agents.ts` |
| bridge.json | `apps/api/src/server.ts` |
| OpenAPI 与文档路由表、操作计数、manifest | `AI-Collaboration-Board-Docs/contracts/openapi.json`、`docs/05-api-contract.md`、`contracts/README.md`、`package-manifest.json`（`npm run docs:build`） |
| 导出图 | `apps/api/scripts/sync-export-schema.mjs --check` 须通过（预计无变化） |
| 新增文档 | `docs/2026-12-07-external-agent-integration.md`、`docs/README.md` 索引、根 `README.md` 接入小节 |

## 7. 验收

1. `npm run check` 通过（新增 CLI 测试、会话类型测试、whoami 测试、文档/契约审计）。
2. 测试票真实闭环（general 票）：`status → context → claim → start → progress → block → resume → complete` 全部成功；故意用旧 ETag 得到 412 并可恢复。
3. 负向各有一次可复现证据：缺凭据、凭据被撤销、父令牌发起写请求、429 退避、412 重取、`external` 会话不出现在会话面板。
4. 凭据卫生：模型可见的对话与命令输出中不出现 `acs_`/`acb_` 明文；login 由 owner 交互完成；`Origin` 缺失时确实 403（证明 CLI 带对了头，而不是服务端被放宽）。
5. 证据放 `experiments/dev-external-dsh/`（README + 脱敏命令日志），不进业务数据库。

## 8. 风险

- **导出/导入兼容**：provider 枚举扩张影响导出 schema 与旧包导入；用旧包回归一次。
- **bridge.json 陈旧**：崩溃后残留 origin 可能指向被复用端口；CLI 只信 whoami 成功，不静默重试。
- **CLI 与 API 版本漂移**：`whoami` 回传 `contract_version`，不符时明确报错。
- **凭据可见性**：DPAPI 文件对同用户进程可读，与 Codex 适配器同级；文档写明，不夸大。
- **范围蔓延**：whoami 是本次唯一新增路由；任何二次新增都要重走契约同步。

## 9. 工作量

约 5–6 个工作日：契约/whoami/会话类型 1.5、bridge 发现 0.5、CLI 2、skill + 文档 1、真实闭环证据 0.5–1。

## 10. 我替你做的决定（请重点核对这几条）

1. **新增 `GET /local/agent/whoami`**，而不是让 owner 手抄 session id（UI 只显示前 8 位，抄不了）。
2. **`provider_auth` 复用 `unknown`**，用 `capabilities.unavailable_reason:'EXTERNAL_PARTICIPANT'` 承载语义，不扩枚举。
3. **`adapters` 不加 `external`**，外部参与者永不工具门槛。
4. **`external` 只从会话面板排除**，身份/归属/ack 列表保留，owner 仍可指派、停止、撤销。
5. **login 由 owner 交互执行**，skill 禁止模型碰 login，凭据永不做命令行参数。
6. **v1 只用 general 票**闭环；`code` 票要求 owner 给完整报告文件，CLI 不探测 git。

留给实现者：CLI 是否复用 api 的类型定义（建议只复用 JSON 形状）；`state.json` 是否按 (agent, project) 分 profile（建议首版单 profile，留 `--profile` 口）；skill 安装脚本的具体形态。
