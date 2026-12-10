# Witchup 后台与 Codex CLI 第一阶段 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 Witchup 作为 Windows 登录后自启的托盘服务运行，通过普通浏览器操作，并支持 Codex CLI 一次授权、多会话协作、历史恢复和验收驱动的精简任务页。

**Architecture:** 基于 origin/main `298f4b819f7ba343972980db7452bf22d9bd9edf`，复用 PR #6 的 DPAPI、自动绑定、回环实例发现和任务事务。独立参与关系替代整票排他会话指派；会话打开由本机代理处理，浏览器关闭不再决定服务寿命。保留现有完成/Git/目录证据规则，以验收报告驱动既有正式完成事务；用户关闭另记事实。

**Tech Stack:** Windows、Node 24/26、TypeScript、Fastify 5、SQLite、原生 HTML/CSS/JavaScript；托盘采用应用自有的 Windows PowerShell WinForms 辅助进程，不引入 Electron 或下载 Codex。

**Spec:** `docs/superpowers/specs/2026-12-09-background-service-codex-cli-design.md`

## Global Constraints

- 第一阶段只支持独立 Codex CLI；优先复用已有登录，不安装、不升级 Codex，不导入全部历史。
- 当前用户托盘、默认随登录启动；关闭浏览器不停止后台或外部 Codex；主动退出不被 CLI 擅自再次拉起。
- Codex 一次授权覆盖全部现有及未来项目，可统一撤销；不展示/复制 token，不要求逐会话或逐项目配置 profile。
- ticket/session 多对多；并行代码修改由 Agent 按仓库规则使用独立目录、管理分支和成果汇合；不新增调度器。
- 断线可继续已授权工作并补交关键记录；不自动频繁生成交接，不远程停止 Codex。
- 普通完成保留全部适用验收、人工确认与 Git 合并门槛；用户豁免和未完成关闭不伪造验收通过。
- 现有数据、旧安装路径、独立托管对话链接、备份与目录授权能力保留；原工作区其他文件不进入本分支。

## Review Focus

- 两个 Codex session 同时处理同一票，且其中一个又切换到另一票：写入不能按最近会话猜目标。由 Task 1、4 测试。
- 服务断线时写入实际成功但响应丢失：恢复后原幂等键对账，不能重复执行或覆盖新任务版本。由 Task 4 测试。
- 新浏览器首次访问和外部网页访问本机地址：前者无需手工配对，后者不得取得 owner 权限。由 Task 5 测试。
- 已打开的历史 session、已删除 worktree、缺失会话记录：不创建第二个写入者，不编造完整交接。由 Task 6 测试。
- 多 session 的部分验收、豁免、已合并成果和用户关闭同时存在：进度、完成与非成功关闭不混淆。由 Task 2、7 测试。

---

### Task 1: 多对多参与关系与并行执行

**Files:** Create `apps/api/src/local/ticket-sessions.ts`, `apps/api/test/ticket-sessions.test.ts`; modify `store.ts`, `executions.ts`, `lifecycle.ts`, `completions.ts`, `agents.ts`, `context.ts`, `git-integration.ts` and corresponding contract/schema sources.

**Interfaces:** Export `registerTicketSessions(app,store,clock)` and `ticketSessions(store)` with `link(ticketId,sessionId)`, `list(ticketId)`, `assertParticipant(ticketId,sessionId)`. Add `GET /tickets/:id/sessions`. Resolve an execution by exact execution ID and authenticated session, never an arbitrary first active execution. Migrate legacy execution/assignment links to the new relation; preserve legacy fields as compatibility projections, not exclusive authority.

- [ ] Write `multiple_sessions_participate_and_one_session_keeps_multiple_tickets`: two sessions join one ticket, first also joins a second ticket, all links survive; distinct directories can start concurrently, same physical workspace remains rejected.
- [ ] Write `execution_commands_resolve_exact_session_and_execution`: foreign execution writes fail; joining another session does not stale the first solely by advancing a global assignment counter; ending one execution leaves the other intact.
- [ ] Run `node --experimental-strip-types --test apps/api/test/ticket-sessions.test.ts`; expected missing feature failures.
- [ ] Add next migration (do not change old migration bytes): relation table, active-per-participant constraint replacing ticket-global unique index, compatibility backfill. Refactor claim/start/guard/currentExecution and all consumers, including lifecycle and Git integration, to use exact participation/execution identity. Preserve authorization, directory claims, context versions and task edit constraints.
- [ ] Run the new tests plus `executions`, `lifecycle`, `completions`, `agent-binding`, `git-integration`, migration/export tests; expected all applicable tests pass after intentional legacy assertions are updated.
- [ ] Commit `feat: support multiple sessions and executions per ticket`.

### Task 2: 验收报告、自动完成与用户例外

**Files:** Create `apps/api/src/local/ticket-assessment.ts`, `apps/api/test/ticket-assessment.test.ts`; modify `completions.ts`, `delivery.ts`, `hierarchy.ts`, `app.ts`, `agents.ts`, export/backup validation and contract sources.

**Interfaces:** `GET /tickets/:id/assessment`; `POST /tickets/:id/assessment-reports` accepts `{session_id,task_version,snapshot_id,criteria:[{criterion_id,status:'pass'|'fail',evidence}],completion_candidate?}`; owner-only `POST /tickets/:id/acceptance-waivers` and `POST /tickets/:id/user-close`, requiring reason and latest version. `assessmentFor(store,ticketId)` returns required/pass/waived counts, per-item source and time, remaining gates and disposition. Extract `finalizeExecution(...)` from existing complete handler as one shared transaction-level validation and finalization path; no direct done write in the new module.

- [ ] Write tests for partial reports from two sessions; 3/5 required passing; unknown evidence; task-version change invalidation; all passed but merge missing; valid completion candidate automatically completes once, leaving other sessions open; explicit human-required criteria remain pending until confirmed.
- [ ] Write owner-waiver and close tests: waiver distinct from pass, unresolved close records user decision and remaining work, does not create Git/accepted-result evidence or silently satisfy dependencies. Agent must not self-authorize either override.
- [ ] Run `node --experimental-strip-types --test apps/api/test/ticket-assessment.test.ts`; expected missing endpoints/behavior failures.
- [ ] Store immutable assessment facts by ticket/requirement version/source; aggregate current evidence and invoke the same complete validator when all applicable gates and a complete result candidate exist. Model user-close separately from accepted successful completion; adapt existing terminal-state/exports consistently. Dependency changes stay explicit normal planning operations following AI/user discussion.
- [ ] Run assessment, completion, delivery, hierarchy, backup/export regression tests; expected no bypass of existing Git or human gates.
- [ ] Commit `feat: derive ticket completion from verified acceptance reports`.

### Task 3: 一次全项目 Codex 连接与自动身份

**Files:** Create `apps/api/src/local/codex-connection.ts`, `apps/api/test/codex-connection.test.ts`; modify `agents.ts`, `agent-binding.ts`, `store.ts`, `apps/cli/src/{main,bridge,profile}.ts`, `integrations/install-skill.mjs`; create `integrations/codex/witchup/SKILL.md`.

**Interfaces:** owner `GET/POST/DELETE /local/codex-connection`; status exposes detected/connected/needs_login and safe errors, never credentials. Persist all-project scope as a token policy that also applies to subsequently created projects. Native session metadata `{provider:'codex',native_session_id,cwd}` is stored alongside automatic binding and mapped across project-bound API identities. Default CLI profile `codex` and project selection are internal; existing `--profile` calls remain compatible.

- [ ] Write real API tests: one click creates protected CLI authorization, project created afterwards is usable, revocation rejects both existing and newly bound sessions, disabled agent is not silently replaced, settings response contains no secret.
- [ ] Write CLI tests: native Codex session ID creates stable isolated binding, two different IDs never share `profile-default`, missing session identity fails clearly instead of guessing; existing legacy profiles remain usable.
- [ ] Run the new tests; expected missing feature failures.
- [ ] Reuse existing DPAPI profile and PR #6 bind exchange. Install global user-scoped Codex instructions without overwriting user-owned modifications. Detect installed CLI using supported executable discovery; no credential copying from Codex, no Codex download. Scope registration and configuration changes occur only after the user connects in settings.
- [ ] Run connection, agent-binding, profile and install-skill tests; expected isolated/new-project/revocation cases pass.
- [ ] Commit `feat: connect Codex CLI once across current and future projects`.

### Task 4: CLI 自动发现、自动拉起与离线补交

**Files:** Create `apps/cli/src/outbox.ts`, `apps/cli/test/outbox.test.ts`; modify `main.ts`, `commands.ts`, `profile.ts`, `bridge.ts`, `protocol.ts` and shared runtime discovery helpers.

**Interfaces:** `enqueueReport(access,event):PendingEvent`, `flushReports(access):FlushResult`; encrypted outbox partitions by native session/project/ticket/execution and preserves idempotency key and occurred_at. `ensureService({dataDirectory,launch}):Promise<URL>` discovers the verified live instance or invokes the installed launcher, respecting explicit-exit marker.

- [ ] Write tests for service absent/auto-start, explicit exit prevents auto-start, stale/wrong bridge rejected, two offline tickets retain separate ordered reports, lost response reuses original key, changed task version/closed task/revoked credential retain facts without blind replay.
- [ ] Run outbox and discovery tests; expected failure.
- [ ] Persist only key progress/block/result reports, continue existing authorized work while disconnected, and re-read SSOT before replay. Do not offline-claim a new task, silently mutate requirements or auto-start new code execution. Ensure profile lock is per binding so concurrent conversations do not block one another for the entire command.
- [ ] Run outbox, commands, recovery, auto-binding and profile tests; expected pass, no secret output.
- [ ] Commit `feat: recover local CLI reports across service interruptions`.

### Task 5: 常驻托盘、普通浏览器与本机能力

**Files:** Create `apps/desktop/{background,tray}.mjs`, `apps/desktop/tray.ps1`, `apps/desktop/test/background.test.mjs`, `apps/api/src/local/browser-session.ts`, `apps/api/test/browser-session.test.ts`, `apps/api/src/local/native-browser.ts`; modify `launch.mjs`, `runtime.mjs`, API `app.ts`, `server.ts`, web bootstrap/native adapters and desktop packaging.

**Interfaces:** `startBackground(options):Promise<{origin,open(path?),stop({explicit}):Promise<void>}>`; stable launch/reuse path guarded by existing lease. Owner browser session entry is a top-level local navigation with Host/Fetch Metadata/source checks and HttpOnly SameSite cookie; normal first local visit has no token-copy or manual pairing. Browser-facing native adapter supports existing directory picker, drafts, export, backup/recovery through bounded owner-authenticated commands, reusing current native service implementations.

- [ ] Write runtime tests: browser close does not call stop, repeated launch opens existing instance, explicit quit saves intent but does not kill external Codex, restart can reuse address or discover a new one, port occupied yields explicit safe recovery.
- [ ] Write browser tests: ordinary local top-level navigation authenticates; cross-site navigation/subresource/fetch, invalid Host, forged Origin and replay cannot obtain owner authority. Do not enable wildcard CORS.
- [ ] Write compatibility tests for normal browser directory choice, drafts, exports and encrypted backup/recovery; owner revocation and cancellation still apply.
- [ ] Run these tests; expected missing feature failures.
- [ ] Implement user-level hidden WinForms tray process (open/status/settings/quit); detach lifetime from Playwright context, retain old managed UI access. Keep service single-instance and loopback only. Replace browser-only bindings with authenticated native adapters while retaining legacy wrappers where needed. Read latest official platform documentation for any unfamiliar system/API behavior before using it.
- [ ] Run new tests plus desktop startup/runtime/backup/prepared-browser tests and API local-app/security tests; expected pass.
- [ ] Commit `feat: run Witchup as a browser-independent tray service`.

### Task 6: 历史会话打开与主动交接

**Files:** Create `apps/api/src/local/session-history.ts`, `apps/desktop/session-launch.mjs`, `apps/api/test/session-history.test.ts`, `apps/desktop/test/session-launch.test.mjs`; modify ticket-session projection, native adapters and agent binding metadata.

**Interfaces:** `GET /tickets/:id/sessions` includes exact native ID, original cwd, this-ticket activity, last-known availability and safe reason; owner `POST /sessions/:id/open-original`; `POST /tickets/:id/session-handoff` accepts `{session_id}` and returns generated_at/body/source_gaps. `openOriginalSession({sessionId,cwd}):Promise<OpenResult>` launches exact `codex resume <id>` without sending an execution prompt.

- [ ] Write tests for same native session linked from two tickets, no unrelated-history scan, missing record/cwd/CLI/permission produce distinct errors, opening never uses `--last`, active known session does not gain a second writer, shell metacharacters are not interpolated.
- [ ] Write handoff tests: explicit request only, timestamps and suggested skills, sources referenced not duplicated, missing conversation stated, no fabricated offline facts, secrets removed, generation does not reassign or complete any task.
- [ ] Run new tests; expected missing feature failure.
- [ ] Implement bounded native metadata lookup, terminal opening through structured process arguments, and deterministic SSOT-backed handoff fallback that works even if the original transcript is unavailable. Save optional exported handoff only to OS temporary directory.
- [ ] Run new history/launch/authority tests; expected pass.
- [ ] Commit `feat: reopen linked Codex sessions and copy user-requested handoffs`.

### Task 7: 精简任务页、底部会话与验收进度

**Files:** Create `apps/web/src/{ticket-sessions,assessment}.js`, `apps/web/test/{ticket-sessions,assessment-view}.test.mjs`; modify `hierarchy.js`, `conversations.js`, `live.css`, `identities.js`, settings/navigation modules, `locales.js` and browser event handling.

**Interfaces:** `renderAssessment(ticket,assessment):string`; `createTicketSessions({api,...})` exposes `render(view)` and `activate(view)` using paged source-tagged sessions, remembered disclosure state and on-demand handoff. New normal task layout contains requirements, acceptance, progress/results, advanced details, bottom related sessions. Existing `?pane=chat` remains reachable.

- [ ] Write view tests: native `<progress>` is labelled and reports required passed/total; zero standards has no false 100%; waived counts separate; pending merge/human conditions visible; user-close distinct from success.
- [ ] Write session/layout tests: no right column on task view, default native `<details>` with first-child `<summary>`, count and this-ticket timestamp visible while collapsed, pagination and state keyed by ticket, external CLI rows shown, original chat route unchanged. Controls must remain keyboard-operable and reachable at narrow widths.
- [ ] Run new tests; expected failures.
- [ ] Implement native progress/disclosure semantics using retrieved modern-web-guidance; move global/project config to appropriate settings, legacy credentials out of normal onboarding, technical context into advanced details. Keep ordinary acceptance evidence readable. Clipboard failure retains a selectable summary; background refresh does not steal focus or reset expanded state.
- [ ] Run web tests and production build; then inspect real Edge/Chrome at desktop and narrow widths, keyboard navigation, empty/error/loading states and legacy chat access.
- [ ] Commit `feat: simplify tickets around acceptance and related sessions`.

### Task 8: 安装、自启、真实客户端验收与交付

**Files:** Modify `apps/desktop/packaging/{Manage.ps1,build.mjs}`, installation wrappers, Windows guides and CLI integration docs; add `apps/desktop/test/background-install.test.mjs`, focused real-client acceptance fixture and `docs/implementation-records/2026-12-09-background-codex-cli.md`; synchronize contract and export inventory sources.

**Interfaces:** installation registers current-user login startup and stable app/CLI entry, default enabled; settings can disable. Uninstall removes only app-owned registrations/integration and preserves data by default. Package includes tray helper and required runtime but never installs Codex.

- [ ] Write installer tests for repeated install/upgrade, old data path, startup enabled/disabled, user-edited skill preserved, rollback and uninstall no accidental user config/data deletion.
- [ ] Run new test; expected missing registration/package failures.
- [ ] Implement owned startup integration and package all new modules; update bilingual docs and API/OpenAPI/export contracts. Build from a committed clean checkpoint so candidate identity is verifiable.
- [ ] Run `npm run check`, schema/document contract audit, `git diff --check`; expected all pass. Run independent whole-branch review and fix material findings with regression tests.
- [ ] Perform real Codex CLI task lifecycle against an isolated test board through installed-style package, including new session, second project created after authorization, service restart, offline report retry, multi-session participation and exact historical reopen. Exercise Edge/Chrome ordinary browser navigation, close/reopen, revoke and backup/directory capabilities. If a manual OS/account authorization is genuinely required, prepare everything first and ask only for that step; do not claim blocked scenarios passed.
- [ ] Produce candidate package and implementation record with exact tested commits/counts and any limitations. Default PR is draft; do not silently merge/publish or replace the live installed application merely to claim completion.
- [ ] Commit `chore: package and verify background Codex CLI workflow`.

## Execution notes

Recommended execution is native in the current chat, with a final independent branch review: the API/CLI/UI tasks share execution and assessment interfaces, so one implementer reduces concurrent protocol drift. All eight tasks are required; successful UI work alone is not delivery of the full approved design.

Initial baseline: `npm ci --ignore-scripts` and full pre-change `npm run check` passed on 2026-12-09 (exit 0): types, all workspace builds, API/Web/desktop/CLI suites and documentation contract audit. Audit recorded 150 operations and 317 named schemas; audit is not installed-software acceptance. Design/plan prep must not be reported as shipped software.
