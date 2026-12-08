# 旧审计逐项复核

对照只读原件 `docs/2026-12-06-ticket-completion-audit.md` 的 §5；不改原审计，不沿用其判断型完成百分比。当前基线为924f4c7加明确记录的工作区改动。

| 原条目 | 当前结论与依据 | 实际证据及边界 |
|---|---|---|
| 5.1 孙卡完成后可显式验收祖父 | 行为可复现，但不是当前契约要求中间父卡先Done。`03-domain-data.md`第6节前明确closure核对全部有效叶子、依赖、活跃执行、当前验收与后代签名；A需另交自己的验收。验收A不自动验收B。 | `experiments/dev-32/verify-audit-leaf-semantics.ts`实际创建A/B/C：C未完成拒绝；C完成后A可显式验收，B保持todo；C重开后A退出Done且closure无效。若要求先逐层验收，应另行修改规格，不能借修bug暗改语义。 |
| 5.2 错commit不拒绝 | 与当前成果不同的commit会422；仓库配置/整合目标变化不会复用旧确认。当前是带证据的owner确认，不是自动远端Git分支成员验证。两者不混称。 | `apps/api/test/delivery.test.ts`及`completions.test.ts`，此前实际Git/浏览器DEV10/11证据；本次重跑delivery。真实远端分支/部署事实依来源单独接收，不能由owner徽标证明自动Git核验。 |
| 5.3 搜索不一致 | 已先复现后统一title/body/key的NFKC、小写、首尾空白语义；各自授权/范围资格仍保留。新增结构索引继续复用同一搜索函数。 | `search-semantics.test.ts`、`ticket-search-work.test.ts`及真实VM原始负载。项目首屏与温热读写显著改善，但首次冷检索仍有明确差距，见性能记录；不宣称所有性能目标通过。 |
| 5.4 旧备份与五升级点 | 原审计对应早期版本。当前已支持冻结历史schema的隔离迁移、原件保护及原生升级点目录/显式归档/恢复管理；不删除原件来解除阻断。 | 全量门禁中的`backup-historical.test.ts`、`upgrade-points.test.ts`等，历史schema1/26隔离恢复及五点归档恢复场景；实际原生保存/文件选择器仍not_run，不由受控回调升级为通过。 |
| 5.5 审批先消费后发送 | 本次主要修复链路。持久化原决定/答案/请求上下文、重开可查询、unknown不重复审批；原生协议无采纳回执时仍unknown。 | dev25受控故障、真实provider原thread续接与丢回执只读对账、reply-history及重复键/新键无第二次native写出。受控丢回执不是现场物理断网。 |
| 5.6 英文和折叠反馈 | 英文默认来源、语言旧回执、复选错误累积及折叠live region已分别补回归；连续错误实际浏览器先RED后GREEN。 | Web视图/locale回归、dev31 remaining-ui、dev32候选及浏览器记录。外部读屏仍独立not_run，不因字符串断言视为读屏通过。 |
| 5.7 复盘回执条件写反 | 原审计推断与ADR-0006及DEV19核对表不同：零产出可最小回执，不强制额外长报告/候选/action；非空正文不要求再写重复回执。空正文且空回执不能recorded。 | `retrospectives.test.ts`的zero-output回归本次重跑通过；保留不可变历史、关闭后编辑拒绝及明确再复盘规则。未修改领域行为。 |

本次复现命令为 `node --experimental-strip-types --test experiments/dev-32/verify-audit-leaf-semantics.ts apps/api/test/delivery.test.ts apps/api/test/retrospectives.test.ts`，完整结果在 `experiments/dev-32/evidence/audit-claim-reproduction-2026-12-07.log`。它是对应场景证据，不替代真实provider、安装、外部来源或整票接收。
