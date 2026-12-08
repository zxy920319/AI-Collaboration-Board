# DeepSeek Harness → Antigravity → Claude Code Implementation Plan

> 执行范围更新（2026-12-08）：用户明确豁免 Claude Code 真实客户端验收，且无安装计划。原 Task 7 中安装/登录客户端及第三次真实模型运行的要求，由独立 claude profile 对真实临时 API 的读取、完整流程和撤销自动化验证替代。DSH 与 Antigravity 仍要求真实客户端证据。此调整已记录在看板009/010的当前验收标准和最终实现记录中。


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用户在三个本机工具中分别打开会话，指定一张看板票后，能看到正确的参与者认领、上报和完成这张票。

**Architecture:** 看板提供一种 `external` 会话，一个 Windows CLI 实现现有票据协议。每个工具用自己登录的 profile 调用同一个 CLI；分别以真实工具内的任务闭环交付。按 DeepSeek Harness、Antigravity、Claude Code 顺序发布。

**Tech Stack:** Node `^24.0.0 || ^26.0.0`、TypeScript、Fastify、SQLite、Windows CurrentUser DPAPI、node:test、各工具的 SKILL.md。

**Spec:** [外部 AI 参与者接入设计 §§2–8](../specs/2026-12-07-external-agent-participant-design.md)。该设计仍待确认。本计划提议将它的外部参与模式延伸至本机 Google Antigravity 和 Claude Code，并把多 profile 提前到首版。每个已登录会话使用唯一 profile；profile 隔离操作状态，同一 Windows 用户仍是 DPAPI 的信任边界。

## Global Constraints

- 唯一新增业务路由为 `GET /api/v1/local/agent/whoami`。写请求沿用 `Origin: http://127.0.0.1:<port>`、UUID 幂等键、原有作用域和 epoch 检查。
- 新 provider 为 `external`；创建输入 `binding_mode:'managed'`，持久化为 `unbound`；`provider_auth:'unknown'`。工具适配器枚举仍为 `codex|link_only`。
- 用户明确指定票据后执行。由 owner 在独立终端登录；凭据不得进入参数、聊天、输出、日志或 ticket。CLI 无第三方运行时依赖。
- 首轮真实验收使用 general 票。code 票需要调用方提供完整 workspace report。看板沿用原有完成与验收权限。

## Review Focus

1. 外部会话位于列表首项时，内嵌面板仍选中可展示会话（任务 1）。
2. 发现文件残留或被另一实例替换时，CLI 不向错误端点发送凭据（任务 2）。
3. 并行会话、重登或凭据撤销时，旧票据缓存不能驱动另一身份写入（任务 3、6）。
4. 429 重试和 412 刷新时，一次用户操作最多成功写入一次（任务 4）。
5. blocked 期间快照更新后，必须读取并确认当前快照才能恢复（任务 4）。

---

## 文件分工与交付点

| 任务 | 文件（仓库根目录为起点） | 职责 |
|---|---|---|
| 1 | `apps/api/src/local/{agents,sessions,schemas,app}.ts`，`apps/web/src/{identities,conversations,locales}.js`，`AI-Collaboration-Board-Docs/contracts/{openapi.json,README.md}`，`AI-Collaboration-Board-Docs/docs/{04-ai-protocol,05-api-contract}.md` | 身份、契约与界面 |
| 2 | `apps/api/src/server.ts`，新增 `apps/api/src/local/bridge-file.ts` | 发布回环端口与实例身份 |
| 3 | 新增 `apps/cli/{package.json,tsconfig.json,src/main.ts,src/profile.ts,src/bridge.ts}`，根 `package.json`、`package-lock.json` | CLI 入口、登录、发现与测试接线 |
| 4 | 新增 `apps/cli/src/{protocol,commands}.ts`，接入 `main.ts` | 票据协议、缓存与重试 |
| 5–7 | 新增 `integrations/dsh/acb-collaboration/SKILL.md`、`integrations/install-skill.mjs`、`docs/2026-12-07-external-agent-integration.md`；更新根 `README.md`、`docs/README.md` | 安装时生成工具专属调用示例；一个工作流源文件 |

### Task 1: 外部身份与项目内会话

**接口**：沿用 `POST /api/v1/projects/{id}/sessions`。whoami 的成功 envelope 中，data 含 `contract_version:"0.14"`、agent、project、session、scopes、credential.expires_at，字段取自 spec §6.2。根据已验证的 bearer 提取身份，忽略外部输入的身份 ID。

- [ ] 在 `apps/api/test/{sessions,agents}.test.ts` 加入 external 创建、whoami、跨项目和撤销用例；在 `apps/web/test/{identity-view,conversation-view}.test.mjs` 加入「external 在首位」和「全为 external」。核心断言：

  ```js
  assert.equal(session.capabilities.unavailable_reason, 'EXTERNAL_PARTICIPANT')
  assert.equal(session.thread_id, null)
  assert.equal(identity.session.id, session.id)
  assert.equal(parentWhoami.statusCode, 409)
  assert.equal(revokedWhoami.statusCode, 401)
  assert.equal(selectedConversation?.id, codex.id)
  ```

- [ ] 运行 `node --test apps/api/test/agents.test.ts apps/api/test/sessions.test.ts apps/web/test/identity-view.test.mjs apps/web/test/conversation-view.test.mjs`，确认当前 external 创建或身份断言失败。
- [ ] 在任务 1 所列文件实现接口。whoami 只允许具有本项目 read grant 的有效 session；父令牌返回 `SESSION_CREDENTIAL_REQUIRED`，拒绝 owner-cookie-only 请求。保留现有鉴权重检和限流。external capabilities 的布尔值全为 false，external + link_only 输入返回 422。仅在会话面板选择前过滤 external，保留身份、指派和 instruction ack 控件，补齐中英文名称。
- [ ] 同步 OpenAPI 和契约操作计数，运行 `npm run docs:build`、`node apps/api/scripts/sync-export-schema.mjs --check`、上一步的测试和 `npm run docs:check`。旧导出包仍可导入，external 会话导出再导入仍为 external；将两个用例放入现有 backup 回归组并运行 `npm test -w @collaboration/api`。以全部通过为准。
- [ ] 仅暂存本任务改动，提交 `feat: identify external participant sessions`。当前工作区已有契约与 API 编辑，共享文件逐块暂存。

### Task 2: 发布可验证的 bridge 地址

**接口**：`publishBridge(directory:string, origin:string):Promise<() => Promise<void>>`。写入 `bridge.json`，字段为 protocol、origin、pid、started_at。CLI 只接受 `acb-local/1`、显式端口、纯 HTTP 127.0.0.1 origin；Windows 上先核对监听端口的 OwningProcess 与发现文件及存活进程启动时间，失败即 `BRIDGE_NOT_RUNNING`。started_at 记录进程启动时间，服务端与 CLI 的时间比较统一到秒。此检查用于识别陈旧实例。

- [ ] 在 `apps/api/test/bridge-file.test.ts` 写 `publishesAfterListenAndRemovesOwnRecord` 和 `olderCleanupPreservesReplacement`，断言 `assert.equal(record.protocol,'acb-local/1')`、`assert.equal(replacement.pid,newPid)`，正常关闭后文件不存在。
- [ ] 运行 `node --test apps/api/test/bridge-file.test.ts`，确认缺失 helper。
- [ ] 在任务 2 所列文件实现 helper。listen 成功后先原子替换文件，再向 launcher 报告 listening；在现有关闭钩子调用对应清理函数，并沿用 runtime 独占数据目录的机制。
- [ ] 重跑上一步测试并运行 `npm test -w @collaboration/desktop`，确认新测试和现有启动测试通过。
- [ ] 提交 `feat: publish local bridge discovery after listen`。

### Task 3: CLI 登录、隔离与只读状态

**接口**：workspace `@collaboration/agent-cli` 的 bin 为 `acb`，构建入口 `apps/cli/dist/main.js`。命令形状 `acb --profile <name> login|status|get <path>`（只有 get 接受 path）。profile 为 1–64 位小写字母、数字、连字符，以字母开头，拒绝 Windows 保留设备名。以 profile 为单位保存 credential.dpapi、state.json 到 spec §6.4 的 agent 目录下。调用 `status` 返回本次 whoami 的 data。

- [ ] 在 `apps/cli/test/profile.test.ts` 写 `keepsProfilesIndependent`、`rejectsWrongListenerBeforeAuthorization`、`failedLoginPreservesPreviousIdentity`、`rejectsRedirectAndAbsoluteGet`。分别断言 `assert.notEqual(a.session.id,b.session.id)`、`assert.equal(bearerRequests,0)`、`assert.equal(active.session.id,previous.session.id)`、`assert.equal(redirectTargetHits,0)`。使用临时目录、虚拟时钟与测试凭据，另加 Windows DPAPI 往返用例。
- [ ] 运行 `node --test apps/cli/test/profile.test.ts`，确认入口或模块缺失。
- [ ] 实现 `main(argv:string[]):Promise<number>`、`resolveBridge(dataDir:string):Promise<URL>` 和 profile 登录。遵循 API config 的 ACB_DATA_DIR 默认值；每次请求前校验 bridge；禁止跟随重定向。get 白名单以完整路径模式匹配 `/projects`、`/projects/{uuid}/tickets`、`/tickets/{uuid}/context`。只允许相对 API 路径。TTY 无回显登录，校验 whoami 和版本后才原子启用新的凭据及空缓存；登录中断仍能读取旧版本。每次命令按 profile 加进程间锁，身份不匹配即清除旧缓存并结束本次写操作。
- [ ] 将 CLI typecheck、build、test 纳入根 `npm run check` 并更新 lockfile。重跑本任务测试，验证不合法 profile、过期凭据、版本不符均非零退出。stderr 仅人读摘要，stdout 的失败对象仅含 code、status、request_id，两个流都没有测试秘密。
- [ ] 提交 `feat: add profile-scoped external agent login and status`。

### Task 4: 通用票据闭环

**接口**：`acb --profile <name> context|claim <ticket>`；`start <ticket> --host H --workspace W --checks C`（C 为 checks_summary 文本）或 `start <ticket> --from-file report.json`；`progress|block|ack|complete <execution> --from-file input.json`；`resume <execution>`。progress/block/complete 的文件采用对应 OpenAPI 请求的业务字段，ack 使用 workspace report。CLI 独占生成 session_id、snapshot_id、expected_assignment_epoch 等协议字段，拒绝文件覆盖。ack 仅在用户已阅读新快照并指示确认时发出。另提供 instruction-ack <project> --revision N --sha256 HASH，按用户实际读过的版本调用 POST /projects/{id}/instruction/acks，session_id 来自 whoami；它与 execution ack 分别测试。

- [ ] 在 `apps/cli/test/commands.test.ts` 用真实本地 API fixture 跑 general 票。读取 context、claim、start、progress、block，更改 instruction、读取新 context、instruction-ack、ack、resume、complete；沿用现有 executions 测试的 workspace report 与完成证据 fixture。另用注入的 fetch/sleep 捕获错误恢复：

  ```js
  assert.equal(doneTicket.state,'done')
  assert.equal(staleResume.code,'CONTEXT_STALE')
  assert.deepEqual(retryKeys,[firstKey,firstKey])
  assert.equal(delayMs,60000)
  assert.equal(writesAfter412,0)
  assert.equal(progressHeaders.has('If-Match'),false)
  ```

- [ ] 运行 `node --test apps/cli/test/commands.test.ts`，确认业务命令尚未实现。
- [ ] 实现 `runCommand(profile:string, argv:string[]):Promise<unknown>`。将票据与 execution 映射保存在该 profile 的 state.json；只使用 ticket 的强 ETag。读取/写入实际响应的 snapshot、epoch、execution ID；进程重启后继续。429 按 Retry-After 原键、原 body 重试一次；412 刷新 context 后返回原错误，用户再次决定。响应丢失时持久保留待确认操作的原键和请求体摘要；重试相同操作复用原键，阻止同票的冲突写入直到重新核对。所有 POST 带正确 Origin。
- [ ] 重跑测试并追加验证：缺 Origin 得 403、父令牌写得 403、旧 epoch 原样返回 409、无完整报告的 code 票无法启动、提交成功但响应丢失后同键重放只产生一条 progress。运行 `npm run check`，全部通过。
- [ ] 提交 `feat: execute ticket lifecycle through the agent CLI`。

### Task 5: DeepSeek Harness 首个可用版本

**接口**：`npm run agent:install -- dsh`，目标为用户目录下 `.agents/skills/acb-collaboration/SKILL.md`。Skill 给出 PowerShell 调用 `& node $env:ACB_CLI --profile dsh status`；同一工具开启第二个独立身份时由 owner 指定另一个已登录的 profile。

- [ ] 在 `apps/cli/test/install-skill.test.mjs` 写 `installsDshSkill`，用临时 home 验证 `assert.match(skill,/--profile dsh status/)`，验证二次安装同内容成功，已有不同内容不覆盖。
- [ ] 运行 `node --test apps/cli/test/install-skill.test.mjs`，确认安装入口缺失。
- [ ] 实现 `installSkill(target,root):Promise<string>` 并登记 npm 脚本。按 spec §6.5 编写工作流，文档说明 owner 创建 agent、选择 external、按票据范围授权、交互登录及撤销；skill 只执行指定票，解释 409 业务码、平台离线与 Done 的含义。
- [ ] 运行安装测试和 `npm run check`。在实际 DSH 中让用户指定一个 general 测试票，完成任务 4 的完整流程。在 `experiments/dev-external-dsh/README.md` 记录工具版本、脱敏事件顺序、归属、412 恢复、撤销后的状态码和凭据泄露扫描结果。真实客户端未连通时保留“待验收”。
- [ ] 提交 `feat: integrate DeepSeek Harness as an external participant`。

### Task 6: Antigravity 独立验收

**接口**：`npm run agent:install -- antigravity <workspace>` 将任务 5 的 skill 渲染至工作区 `.agents/skills/acb-collaboration/SKILL.md`，默认 profile 为 `antigravity`。本机工作区安装位置见 [Google Antigravity 官方文档](https://antigravity.google/docs/ide/skills/)。

- [ ] 在安装测试新增 `installsAntigravityWorkspaceSkill`，断言 `assert.equal(relativePath,'.agents/skills/acb-collaboration/SKILL.md')`（路径规范化后），以及 `assert.match(skill,/--profile antigravity status/)`。
- [ ] 运行 `node --test apps/cli/test/install-skill.test.mjs`，确认目标尚未识别。
- [ ] 扩展同一安装函数、命令帮助和接入指南。由 owner 用独立 external 会话登录该 profile。对重复安装沿用任务 5 的保护。
- [ ] 重跑安装测试；在本机 Antigravity 调用 skill 完成一张新 general 票。让 DSH 同时查询自己的票，核对两个 whoami、execution 和看板活动归属。撤销 Antigravity 凭据后，验证其 status 返回 401、DSH 仍能读取。在 `experiments/dev-external-antigravity/README.md` 记录脱敏结果。
- [ ] 提交 `feat: integrate local Antigravity workspace sessions`。

### Task 7: Claude Code 独立验收

**接口**：`npm run agent:install -- claude <workspace>` 渲染至 `.claude/skills/acb-collaboration/SKILL.md`，默认 profile 为 `claude`；本机 Claude Code 会话用 `/acb-collaboration` 调用。项目 skill 布局见 [Claude Code 官方文档](https://code.claude.com/docs/en/skills)。

- [ ] 新增安装用例 `installsClaudeProjectSkill`，断言 `assert.equal(relativePath,'.claude/skills/acb-collaboration/SKILL.md')` 和 `assert.match(skill,/--profile claude status/)`。
- [ ] 运行 `node --test apps/cli/test/install-skill.test.mjs`，确认 Claude 安装目标尚未识别。
- [ ] 扩展同一安装函数和接入指南，在本机 Claude Code 新会话中使用已登录的独立 profile。记录工作目录、安装命令和调用方式。
- [ ] 运行 `npm run check`；用 Claude Code 完成第三张 general 票，核对每张票的 session 与操作者、Claude 凭据撤销后的 401，以及 Codex 对话仍可打开。在 `experiments/dev-external-claude/README.md` 记录客户端版本和脱敏结果。三个工具分别有真实证据后标记整个计划完成。
- [ ] 提交 `feat: integrate local Claude Code project sessions`。
