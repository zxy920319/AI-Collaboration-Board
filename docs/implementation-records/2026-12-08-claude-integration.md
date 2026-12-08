# AICOLLABORATION-009 Claude Code 安装与读取

2026-12-08 用户明确豁免真实 Claude Code 客户端验收，无安装或登录计划。本票交付自动化与接入入口，不声称本机 Claude 已运行。

- `npm run agent:install -- claude <workspace>` 生成 `.claude/skills/acb-collaboration/SKILL.md`，调用 `/acb-collaboration`，默认独立 claude profile。
- 安装器测试先因 UNKNOWN_CLIENT 失败；实现后三个目标的安装测试全部通过。同内容重装可重试，不同内容保留。
- 真实临时 API 中为 claude、dsh、antigravity 分别签发独立会话凭据，通过公开 CLI 读取各自身份。Claude context 返回选定票、当前 Instructions 和发布 Spec。读取后票仍 todo、未指派，execution 数量零。
- `npm run test -w @collaboration/agent-cli` 17 项通过；`npm run build`、`npm run typecheck`、`git diff --check` 通过。测试凭据仅存临时 DPAPI profile，输出检查不含凭据。
- 当前分支尚未合并 main，未部署到运行中的工作台。完整 Claude profile 协议流程与最终回归由 010 验证。
