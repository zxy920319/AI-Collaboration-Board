# 本地 AI 自动绑定实施计划

> 在当前会话按任务实施，使用 test-driven-development 和 verification-before-completion 验证。

**Goal:** 一次授权本地 AI，后续会话自动 headless 接入。

**Architecture:** 父 token 只增加自动绑定权限；自动签发的 session 凭证继续走现有业务授权。复用 collaboration_sessions record 保存绑定键，不修改历史迁移。

**Tech Stack:** Node、TypeScript、Fastify、SQLite、Windows DPAPI、现有原生 HTML 界面。

**Spec:** `docs/superpowers/specs/2026-12-08-local-ai-auto-binding-design.md`

## 约束与检查重点

- 不扩大项目 scopes，不将秘密写入日志、幂等记录、文档或命令参数。
- 多会话操作状态隔离；重试沿用会话及原操作身份。
- 撤销、禁用、权限变更和归档项目在事务内重新检查。
- 原生会话 ID 不可用时默认绑定必须稳定，且不要求人工设置。
- 旧 session profile、已有管理会话、备份与导出继续兼容。

## Task 1: API 自动绑定

- [x] 增加 `apps/api/test/agent-binding.test.ts`，先证明缺少自动绑定。
- [x] 在 `agents.ts` 允许父 token 调用唯一新增绑定接口，在 `agent-binding.ts` 事务内复用/创建外部 session 与受限凭证；更新契约与授权默认有效期。
- [x] 验证同键复用、不同会话隔离、审计、项目权限、撤销/过期、重启与不泄露秘密。

## Task 2: CLI 一次配置

- [x] 增加真实 API + CLI profile 回归用例，先证明父 token 不能登录。
- [x] 修改 `profile.ts`、`bridge.ts`、`main.ts`：保存父 token，自动绑定，分别存储每个会话的操作状态，保留旧 profile。
- [x] 验证跨进程与跨 session 无登录、DPAPI 加密、旧凭证兼容、撤销和默认绑定。

## Task 3: 界面和集成说明

- [x] 更新身份面板行为用例，证明手动入口仍存在。
- [x] 移除 `identities.js` 中会话注册和凭证操作，更新双语引导、CLI 协议和集成说明。
- [x] 运行 typecheck、build、全套测试、文档检查，并复核完整 diff。


## 验证与审查记录

- API 自动绑定用例先出现 404；实现后复用、隔离、真实写入审计、撤销、禁用、续期、服务重启及事务内授权检查均通过。
- CLI 父凭证登录用例先出现 SESSION_CREDENTIAL_REQUIRED；实现后 Windows DPAPI、跨进程与会话状态隔离、稳定默认绑定和旧 profile 回归通过。
- 独立审查发现自动绑定键破坏导出、不同会话被全局锁阻挡。分别以真实导出 422 和并发 PROFILE_BUSY 用例复现，再修复到通过。额外修复事务内权限刷新后仍使用旧 actor 的问题。
- 最终类型检查、构建通过；API 441、Web 155、Desktop 40、CLI 22，共 658 项测试全部通过。首次组合检查在最后的 docs:check 报文档清单过期（独立检出行尾标准化）；重新生成清单后 docs:check 通过。
- 新能力尚未打包安装到用户正在运行的 Witchup。平台执行记录回写因无可用 CLI profile、窗口控制故障而尚未成功，不能将本文件当作回写证据。

- 最终补充应用内对话创建入口回归：正常新建受管 Codex 对话保留，外部配对入口继续移除。


## 合并前复核

- 规范轴未发现明确违规；重复会话默认结构属于非阻塞维护建议。
- 需求轴发现外部 session 的 Git 集成未使用项目已有目录授权。真实 Git 自动绑定→认领→开始→prepare 用例先返回 DIRECTORY_DENIED；用户明确授权限定范围后，修复为仅外部会话使用项目已有有效 read_write 授权。
- 新增完整 Git 合并→verify→complete 回归，以及缺失、只读、撤销、受管会话隔离回归。7 项针对性测试、类型与文档门禁通过；独立复核确认 P1 已修复且未扩大到受管会话。
- 用户已成功完成本机登录；Witchup AICOLLABORATION-030 已登记执行、进展和 PR #6，并回读确认。此前“未打包／未回写”仅是早期检查时点的状态。
