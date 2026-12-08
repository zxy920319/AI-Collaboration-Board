2026-12-08更新。当前32票done，剩余六票接收见[最终接收](2026-12-08-ticket-closeout.md)。下文为2026-12-07归档历史。

# 逐票验收索引（2026-12-07）

当前票据状态（2026-12-07 用户最终决定）：**26 张 done、6 张 in_progress**。DEV-07、12、15、16、23、24、27、28、29、30、31 已按用户指令直接标记 done，剩余验收豁免、不再执行；原始测试结果不改写为通过。剩余 DEV-14、17、18、21、26、32。详见[用户关闭决定](2026-12-07-acceptance-deferral.md)。此前 15/17 及“验收延期”口径仅为历史，已被本决定替代；归档包和本机试用未修改。

当前：15张done、17张in_progress、0张planned。以0.14契约中的每张票及每个AT为索引。JSON保留每个AT的最终接收状态、既有证据路径、本次已跑子场景及准确剩余项。`not_run`表示完整组合验收尚未关闭，不抹去局部已通过证据；文档票的pass只覆盖文档接收。没有凭完整测试套件批量关闭软件票。

全项目范围已冻结：不扩票、不新增票、不加功能；仅完成本轮验证和归档后停止。见[范围冻结记录](2026-12-07-scope-freeze-and-archive.md)。

[机器可读逐AT记录](2026-12-07-acceptance-ledger.json)；[本次实际执行与限制](2026-12-07-independent-follow-through.md)。

| 票 | 承担AT | 尚需接收的具体范围 |
|---|---|---|
| DEV-01 | AT-001, AT-002, AT-044, AT-045, AT-049, AT-050, AT-068 | done：Projects首页、双项目隔离、真实重开与owner授权逐项接收，见2026-12-07-foundation-scope-acceptance.md；其他票共享AT责任独立 |
| DEV-02 | AT-003, AT-004, AT-005, AT-056, AT-061 | done：分类树、嵌套结构、原子移动/归档与精确叶子聚合逐项接收，逐项接收见2026-12-07-domain-scope-acceptance.md；其他票共享AT责任独立 |
| DEV-03 | AT-007, AT-008, AT-009, AT-010, AT-011, AT-012, AT-062 | done：任务准备、并发依赖、规划授权及旧context完成门槛逐项接收，逐项接收见2026-12-07-domain-scope-acceptance.md；其他票共享AT责任独立 |
| DEV-04 | AT-005, AT-006, AT-074 | 本票Spec职责已逐项接收；共享AT中的其他References/端到端/发布责任不提升 |
| DEV-05 | AT-021, AT-074 | done：Instructions规范hash、owner发布、不可变历史与逐session核对逐项接收，逐项接收见2026-12-07-domain-scope-acceptance.md；其他票共享AT责任独立 |
| DEV-06 | AT-001, AT-010, AT-030, AT-046, AT-047, AT-062, AT-063 | done：token/grant与三个session并发工作身份隔离逐项接收，逐项接收见2026-12-07-execution-scope-acceptance.md；其他票共享AT责任独立 |
| DEV-07 | AT-011, AT-021, AT-024, AT-036, AT-037, AT-038, AT-064 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-08 | AT-013, AT-022, AT-023, AT-058, AT-063, AT-073 | done：原子认领/开始、目录互斥、工具就绪门槛与拆分逐项接收，逐项接收见2026-12-07-execution-scope-acceptance.md；其他票共享AT责任独立 |
| DEV-09 | AT-014, AT-015, AT-016, AT-065 | done：进展时间/来源、阻塞恢复、显式停止与交接逐项接收，逐项接收见2026-12-07-execution-scope-acceptance.md；其他票共享AT责任独立 |
| DEV-10 | AT-012, AT-017, AT-018, AT-059, AT-061 | done：原子完成、AC成果、显式父收口及重开失效逐项接收，逐项接收见2026-12-07-domain-scope-acceptance.md；其他票共享AT责任独立 |
| DEV-11 | AT-019, AT-020 | done：精确commit来源、owner确认与审核拒绝原子重开逐项接收，逐项接收见2026-12-07-domain-scope-acceptance.md；其他票共享AT责任独立 |
| DEV-12 | AT-026, AT-027, AT-028, AT-055, AT-057 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-13 | AT-006, AT-021, AT-025 | 本票页面/版本/接入职责已接收；共享AT的其他票责任不变 |
| DEV-14 | AT-014, AT-029, AT-031, AT-035 | 参考4vCPU/8GiB性能、真实运行观察；本机规模证据已有且不等价 |
| DEV-15 | AT-032, AT-048, AT-067, AT-078 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-16 | AT-033, AT-054, AT-069, AT-078 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-17 | AT-001, AT-008, AT-013, AT-016, AT-017, AT-021, AT-022, AT-023, AT-028, AT-030, AT-032, AT-033, AT-034, AT-035, AT-046, AT-051, AT-079, AT-080 | 18项AT总验收；独立VM、双目录/全闭环、外部辅助技术、参考性能仍逐项开放 |
| DEV-18 | AT-025, AT-027, AT-032, AT-033, AT-049, AT-051, AT-052, AT-053, AT-054, AT-055, AT-069, AT-080 | 最终面向用户试跑与发布接收；公开发布渠道/签名策略须产品决定 |
| DEV-19 | AT-036, AT-037, AT-038, AT-039, AT-040, AT-041, AT-042, AT-043, AT-060, AT-065, AT-066 | 仅文档接收已完成；运行时AT由对应软件票负责，保留原次要问题 |
| DEV-20 | AT-044, AT-045, AT-046, AT-047, AT-048, AT-049, AT-050, AT-051, AT-054, AT-055, AT-062, AT-063, AT-064, AT-067, AT-080 | 仅文档接收已完成；运行时AT由对应软件票负责，保留原次要问题 |
| DEV-21 | AT-054, AT-069, AT-080 | 独立干净机与Shell双击入口、实验选型最终接收 |
| DEV-22 | AT-044, AT-045, AT-046, AT-051, AT-079 | done：回环服务、目录/凭据安全及SQLite事务迁移逐项接收，见2026-12-07-foundation-scope-acceptance.md；其他票共享AT责任独立 |
| DEV-23 | AT-070, AT-072, AT-080 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-24 | AT-070, AT-072 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-25 | AT-071 | 本票AT071职责已逐项接收；reply无采纳回执仍unknown；其他票责任不变 |
| DEV-26 | AT-073 | 静态/无认证原生同步、重开对账、真实原ID刷新已逐项接收；OAuth登录/凭据代理尚未实现，新候选和性能独立；见native-tool-sync-acceptance |
| DEV-27 | AT-074 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-28 | AT-075, AT-076 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-29 | AT-077 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-30 | AT-036, AT-037, AT-038, AT-039, AT-040, AT-041, AT-042, AT-043, AT-060, AT-065, AT-066 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-31 | AT-076 | done：用户明确豁免剩余验收并关闭，不再执行；原场景与证据见机器台账 waived_remaining_acceptance |
| DEV-32 | AT-052, AT-053, AT-054, AT-069, AT-080 | 独立VM默认安装、Shell入口、公开官网、生产签名/发布及完整协作复盘闭环 |

DEV04也已按Spec职责接收为done，接收单2026-12-07-dev04-acceptance.md；与DEV13/25及文档DEV19/20合计5张done，27张in_progress，0张planned。VM安装与性能子项的pass/fail/not_run已追加到机器台账，未因局部通过关闭共享AT的其他责任。

续作逐项接收新增DEV02/03/05/06/08/09/10/11，共13张done、19张in_progress、0张planned；上段5/27为前轮历史。票据AT的pass只覆盖该票职责，不将其他票共享AT或完整发布计为通过。当前本机试用已交付，最终用户反馈与独立外部验收继续开放。

随后基础职责DEV01/22接收，当前15done/17in_progress；前述5/27、13/19均为阶段历史。接收单2026-12-07-foundation-scope-acceptance.md。


## 历史决定：11 张票延期验收（已被用户直接关闭决定替代）

DEV-07、12、15、16、23、24、27、28、29、30、31 的剩余完整验收经用户决定跳过本轮，留待后续迭代；本轮不再追验或等待补测。管理口径为 **15 已完成 / 11 验收延期 / 6 其他未关闭**。原状态及 AT 结果保留，不把跳过记作通过；其他票的共享验收不随之关闭，也不自动授权后续开发。详见[延期决定](2026-12-07-acceptance-deferral.md)。

此为包外文档修订，冻结归档包及历史验证身份不变；不改产品代码、不重新打包或替换试用。
