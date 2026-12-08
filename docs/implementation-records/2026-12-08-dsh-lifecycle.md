# AICOLLABORATION-006 DSH 完整执行验收

DSH 0.2.2-rc.5 在用户已批准的隔离完整权限会话中，使用已安装 skill 和独立 dsh profile 执行实际 CLI。临时看板记录了 context、claim、重新读取、start、progress、block、要求变更后的旧 ETag 412、Instructions v2 明确确认、execution ack、resume、progress、complete 及撤销后 status 401。最终票据为 done，实际 session、execution、completion 与调用结果一致。

测试协调者只在 block 后发布 fixture 决定，在 complete 后撤销 fixture 凭据。DSH 自己通过 CLI 执行所有 agent 操作。测试数据为隔离的临时项目，结果保存在 experiments/dev-external-agents/dsh-lifecycle.json；测试凭据没有进入模型提示、结果或证据。

本轮只读代码审查发现两项恢复问题并已修复：同会话凭据替换现在保留 journal 与执行映射，兼容旧令牌摘要绑定的缓存；profile 锁复用现有原生 OS 文件租约，崩溃、空锁文件和 PID 复用不再推断所有权。共享模块同步接入 Codex 和桌面打包。独立复审确认两项修复，无新增 Critical/Important 问题。原生租约、profile 与恢复回归通过。

真实 DSH 全闭环测试 1 项通过。新增 rotation 用例模拟先提交丢响应、再撤销旧凭据并替换同会话凭据，retry 仍仅返回原进展，随后可继续执行。合并与部署保持独立记录。
