# AICOLLABORATION-010 最终验收

## 用户确认的验收边界

用户于2026-12-08明确豁免 Claude Code 真实客户端验收，无安装或登录计划。保留 Claude 项目 skill、独立 profile、真实临时 API 自动化读取和完整协议验证。DSH 与 Antigravity 均保留真实客户端验收要求。010在008真实验收完成、009安装与读取完成后才按协议认领、读取当前context和依赖并启动。

## 三个接入结果

- DeepSeek Harness 0.2.2-rc.5：真实读取与完整生命周期通过，见 `experiments/dev-external-agents/dsh-lifecycle.json`。workspace-write 下的 DPAPI/端口核对子进程限制如实记录；仅在用户批准的临时隔离验收使用完整权限，会话已退出。
- Antigravity CLI 1.5.26：同一临时看板、同一项目的独立会话完整执行通过，见 `agy-pair-lifecycle.json`。认证会话审计覆盖claim/start/progress/block、旧resume 412、独立instruction-ack、execution ack、resume、complete，撤销后该凭据whoami401，另一真实DSH会话仍可读取自己的票。限定CLI的会话权限未写回持久配置。
- Claude：仅公开CLI自动化，见 `claude-automation.json`。在真实临时API中完成general票，独立profile的任务归属正确、completion唯一；明确读过owner新要求并分别确认，恢复后完成；CLI拒绝结束后继续上报，撤销后401，其他两个profile的身份/context仍可读。不声称安装、登录或运行了真实Claude客户端。

## 最终验证

2026-12-08 `npm run check` exit 0：API423、Web148、桌面39、CLI18，共628项通过，无失败、取消或跳过。类型检查、各workspace构建和文档检查均通过。兼容回归覆盖原有Codex、旧逻辑/物理包导入导出、external身份和运行时契约。文档契约审计143 operations、303 named schemas通过；审计自身的文档范围不冒充软件验收，软件依据为上述运行测试与真实客户端事件。

独立focused Claude生命周期测试1项通过。`git diff --check`通过。CLI、integrations、脱敏验收证据、实现记录及接入指南的 `ac[bs]_[0-9a-f]{64}` 模式扫描零匹配。安全登录、profile隔离、DPAPI、重定向拒绝、原键重试/送达未知、凭据轮换、显式确认等CLI回归一并通过。

## 完成、合并与部署

各票须以看板complete响应及回读为完成依据；父卡使用closure-preview及closure汇总，不直接执行父卡。用户对Claude真实验收的豁免在父卡验收证据中明确记录，原规格的三次真实模型要求按当前明确指令调整为两次真实客户端加Claude自动化。

成果位于本地 `codex/external-agent-identity` 分支，包含独立Claude分支的本地整合。未合并 `main`，未推送或部署，未重启当前工作台进程；运行中的旧应用不会因Done自动更新。用户已有 `docs/improvement-backlog.md` 未加入提交。
