# AICOLLABORATION-008 Antigravity 完整执行验收

2026-12-08 使用 Antigravity CLI 1.5.26 与 DeepSeek Harness 0.2.2-rc.5，连接同一真实临时 API、同一项目。两者各有独立会话凭据、profile 和不同 general 测试票。凭据保存在临时 DPAPI 配置，未放入模型提示或参数。

`WITCHUP_REAL_CLIENT=agy WITCHUP_CLIENT_MODE=pair WITCHUP_DSH_PERMISSION=danger-full-access node --test experiments/dev-external-agents/clients.test.ts` 最终通过，1 pass、0 fail，约755秒。Windows 中以 PowerShell 环境变量语法设置以上变量。

服务端按实际认证 session 验证：status/context → claim → 新 context → start → progress → block → owner 发布 Instructions v2 → 旧 resume 412 → 新 context → instruction-ack 201 → execution ack 200 → resume 200 → progress → complete 200。最终票为 done，execution 归属 Antigravity 独立会话。随后撤销其凭据，明确该凭据的 whoami 返回401。DSH 首次读取在主执行前，撤销后同一 DSH profile 的 status/context 仍200，票仍todo、归属未改，客户端阶段无写请求。

完整脱敏事件及两个客户端实际输出：`experiments/dev-external-agents/agy-pair-lifecycle.json`。输出凭据模式扫描为零，主输出与stderr诊断未发生脱敏替换。此前失败尝试保留在临时日志：headless 软拒绝命令和短时限超时均未冒充完成。最终使用仅本会话的限定 CLI 命令允许规则，保留原 ask/deny，未更改用户持久配置。DSH 完整权限仅限用户明确批准的临时隔离验收。

本票仅完成源码与验收；未合并 main，未重启或部署运行中的工作台。Claude 真实客户端验收已获用户明确豁免，另由009/010记录自动化边界。
