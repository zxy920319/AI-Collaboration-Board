# 当前实施进度

更新：2026-12-07，Europe/London。此页与票据机器索引同步；原始需求、依赖和验收责任不变。

## 如何读进度

此前32张票仍沿用12月1日的30 planned /2 ready初始状态，未反映实际实施。现已纠正状态维护：28张 in_progress，2张 planned，2张 documentation done。没有把未关闭验收的票批量标成 done，也不能以进行中票数除以总票数换算完成率。

区分三个层次：主体已实现、本地场景有证据、整票强制验收已关闭。前两项不等于第三项，更不等于可公开发布。现有本地证据保存在项目仓库的 experiments、docs/implementation-records 和自动化测试中；下表位置均相对于仓库根目录。

## 剩余工作估计

以当前范围内可可靠交付的完整本机产品为口径，工程估计约完成60%–70%，剩余30%–40%。这不是逐票工时加权或实测剩余工期；安装/provider/灾备验收的不确定性较大，应随真实验收结果修正，不能将票数或测试数当作百分比。

主要余量：DEV15共享升级验收收尾；DEV16安装与生产灾备剩余验收；DEV24/25真实Codex联合验收；DEV28整票独立验收与2项次要界面问题；DEV17/18/32整体安全、用户试跑、分发安装及发布交接。DEV19/20文档差异已独立接收；仅关闭文档责任，历史同步幂等运行差异明确交给DEV24/17。

最近完整代码检查为370 API、133 web、31 desktop测试及类型/构建/文档检查。DEV28本地中英与无障碍阶段已通过一次独立审查及一轮修复，6项实质问题已关闭，53组实际应用窗口与6组受控场景通过，保留2项次要界面问题。此前DEV15逻辑恢复及DEV16一致备份本地成果已接收；共享升级、整票安装/provider与外部真实环境验收仍独立待完成。

## 每票实际状态

| 票据 | 状态 | 已取得的成果 | 尚未关闭 | 证据位置 |
|---|---|---|---|---|
| [DEV-01](tickets/dev-01.md) | in_progress | 项目、归档与本机首页主体已实现 | 票据验收汇总与安装环境验证尚未统一关闭 | `apps/api/test/projects.test.ts` |
| [DEV-02](tickets/dev-02.md) | in_progress | 分类树、嵌套卡与归档主体已实现 | 票据验收汇总与最终整体验收待关闭 | `apps/api/test/hierarchy.test.ts` |
| [DEV-03](tickets/dev-03.md) | in_progress | 任务定义、准备条件、依赖与规划写入已实现 | 票据验收汇总与最终并发验收待关闭 | `apps/api/test/transitions.test.ts` |
| [DEV-04](tickets/dev-04.md) | in_progress | Spec 修订、导入原件和引用已实现 | 票据验收汇总待关闭 | `apps/api/test/specs.test.ts` |
| [DEV-05](tickets/dev-05.md) | in_progress | 权威 Instructions 发布与版本核对已实现 | 票据验收汇总待关闭 | `apps/api/test/instructions.test.ts` |
| [DEV-06](tickets/dev-06.md) | in_progress | agent 凭据、项目授权与 session 身份已实现 | 真实 provider 联合验收及票据汇总待关闭 | `apps/api/test/sessions.test.ts` |
| [DEV-07](tickets/dev-07.md) | in_progress | 上下文快照、版本核对与按需读取已实现 | 票据验收汇总与真实 provider 连续性待关闭 | `docs/implementation-records/2026-12-02-authority-document-pages.md` |
| [DEV-08](tickets/dev-08.md) | in_progress | 认领、目录互斥与活跃票原子拆分已实现 | 真实 provider/目录联合验收与最终汇总待关闭 | `experiments/dev-08/README.md` |
| [DEV-09](tickets/dev-09.md) | in_progress | 进展、阻塞、停止及交接主体已实现 | 真实 provider 连续性及票据汇总待关闭 | `experiments/dev-09/README.md` |
| [DEV-10](tickets/dev-10.md) | in_progress | 成果完成、父卡收口与重开主体已实现 | 票据验收汇总与最终端到端验收待关闭 | `experiments/dev-10/README.md` |
| [DEV-11](tickets/dev-11.md) | in_progress | 人工验收、合并和发布来源确认已实现 | 外部原件/仓库事实仍需实际核对；最终票据汇总待关闭 | `experiments/dev-11/README.md` |
| [DEV-12](tickets/dev-12.md) | in_progress | 嵌套三栏、详情、冲突与手机流程主体已实现 | 完整无障碍、中英与最终端到端验收未完成 | `docs/implementation-records/2026-12-02-board-scope-order.md` |
| [DEV-13](tickets/dev-13.md) | in_progress | Instructions、Spec 页面与接入说明已实现 | 票据验收汇总待关闭 | `docs/implementation-records/2026-12-02-authority-document-pages.md` |
| [DEV-14](tickets/dev-14.md) | in_progress | 搜索、活动记录与游标同步已实现 | 参考硬件性能、真实运行观察联合验收与汇总待关闭 | `experiments/dev-14/README.md` |
| [DEV-15](tickets/dev-15.md) | in_progress | 导出与逻辑恢复已完成独立审查修复和本地阶段验证 | 共享 AT078 的分发升级部分待 DEV16/发布验收；真实 provider、干净机和人工保存对话框仍独立未验证 | `experiments/dev-15/README.md` |
| [DEV-16](tickets/dev-16.md) | in_progress | 一致备份/隔离恢复及升级点显式归档/取回经独立审查修复接收；完整370 API/133 web/31 desktop通过 | 原生窗口、安装/升级/卸载/干净机及生产灾备由用户手动复核；各阶段次要问题保留 | `experiments/dev-16/README.md` |
| [DEV-17](tickets/dev-17.md) | in_progress | 历史同步幂等经独立审查及一次修复接收，15项专项与完整回归通过 | 整体验收仍未关闭；真实provider及安装/干净机由用户手动复核（not_run） | `experiments/dev-17/README.md` |
| [DEV-18](tickets/dev-18.md) | planned | 安装用户试跑与发布交接尚未执行完成 | 依赖整体验收、安装包和用户试跑 | `AI-Collaboration-Board-Docs/docs/tickets/dev-18.md` |
| [DEV-19](tickets/dev-19.md) | done | 0.14文档差异及FR/AT代码责任经独立复核接收，5项审计漏检已修复 | 仅文档接收；2项次要问题保留，软件AT由code票独立验收，历史同步幂等交DEV24/17 | `docs/implementation-records/2026-12-06-contract-baseline-audit.md` |
| [DEV-20](tickets/dev-20.md) | done | 0.14文档差异及FR/AT代码责任经独立复核接收，5项审计漏检已修复 | 仅文档接收；2项次要问题保留，软件AT由code票独立验收，历史同步幂等交DEV24/17 | `docs/implementation-records/2026-12-06-contract-baseline-audit.md` |
| [DEV-21](tickets/dev-21.md) | in_progress | 安装与桌面外壳有实际实验记录 | 干净 Windows 验证由用户选择跳过；不计为通过；生产分发验收仍未完成 | `experiments/dev-21/README.md` |
| [DEV-22](tickets/dev-22.md) | in_progress | 本地服务安全启动与 SQLite 基础迁移已实现 | 生产安装环境与整体验收待关闭 | `experiments/dev-22/README.md` |
| [DEV-23](tickets/dev-23.md) | in_progress | Codex 协议兼容与单写者已有实验记录 | 真实 provider 对话、审批和续接的完整验收待关闭 | `experiments/dev-23/README.md` |
| [DEV-24](tickets/dev-24.md) | in_progress | 内嵌对话、审批及事件的本地实现已具备 | 真实登录后的对话/审批/事件联合验收未完成；登录本身不等于验证通过 | `experiments/dev-24/README.md` |
| [DEV-25](tickets/dev-25.md) | in_progress | 保存决定、可靠交回及对账的本地实现已具备 | 真实原 thread 接收、断线对账和可靠交回验收未完成 | `experiments/dev-25/README.md` |
| [DEV-26](tickets/dev-26.md) | in_progress | 项目工具清单、版本核对与就绪报告已实现 | 真实工具环境/provider 联合验收和票据汇总待关闭 | `experiments/dev-26/README.md` |
| [DEV-27](tickets/dev-27.md) | in_progress | 参考资料、附件和来源关联主体已实现 | 最终票据验收汇总待关闭 | `experiments/dev-27/README.md` |
| [DEV-28](tickets/dev-28.md) | in_progress | 中英与无障碍本地阶段经独立审查及一轮实质修复接收，53项实际窗口与6项受控场景通过 | 整票AT075/076的真实安装及外部辅助技术等独立验收待收口；保留2项次要界面问题 | `experiments/dev-28/README.md` |
| [DEV-29](tickets/dev-29.md) | in_progress | 跨层需关注筛选与手机直接处理主体已实现 | 真实待发送命令及来源直达的剩余验收待关闭 | `experiments/dev-29/README.md` |
| [DEV-30](tickets/dev-30.md) | in_progress | 关联复盘、经验审批和落实已通过本地阶段审查 | 外部原件事实、真实 provider 与最终票据汇总仍独立待核对 | `docs/implementation-records/2026-12-03-retrospective-candidates.md` |
| [DEV-31](tickets/dev-31.md) | in_progress | 摄影背景、遮罩和持久化已通过本地阶段审查 | 两个已记录的小问题、完整辅助技术及最终票据汇总待关闭 | `docs/implementation-records/2026-12-04-persistent-backgrounds.md` |
| [DEV-32](tickets/dev-32.md) | planned | 当前业务版本的可分发安装包尚未完成发布验证 | 生产安装、升级、许可证、卸载与发布验证未完成 | `AI-Collaboration-Board-Docs/docs/tickets/dev-32.md` |

## 验收边界

用户选择跳过的干净Windows机器验证仍记为not_run；真实provider接收/审批/续接、人工SaveFileDialog操作、物理WAL备份和分发升级不由本地模拟或结构检查替代。各票保留其原始强制验收项，待输入、观察、结果及证据接收后才关闭。

用户于2026-12-06明确将真实provider联合验收、安装与干净机验证移交手动复核。Agent继续代码修复、受控验证及必要交付材料；相关结果保持not_run/user_manual_review，不能写为通过。完整边界见仓库根`docs/2026-12-06-manual-verification-handoff.md`。

2026-12-06本地可靠性阶段已接收：旧版加密备份先验证原版本再隔离迁移、草稿失败及并发新输入的保存屏障、干净源码构建顺序。无dist源码完整check345 API/133 web/18 desktop通过，保留4项次要问题。升级恢复点显式归档/私有点取回已另阶段接收；真实provider及安装/干净机不由此通过。归档位于仓库根`docs/implementation-records/2026-12-06-review-reliability-fixes.md`。


2026-12-07升级恢复点管理本地接收：显式归档保留、原密钥取回独立停用副本和明确打开/重试入口，经一次独立审查及一轮4项实质修复接收。源码d1679b5完整370 API/133 web/31 desktop及类型/构建/文档、10Python审计通过，保留3项次要问题。实际原生交互及用户手动分组仍not_run。独立试用快照已在自有临时数据上通过真实页面和重启持久化5项检查，供用户尽快开始迭代，详见仓库根docs/2026-12-07-preview-baseline.md；不代表安装版或整票完成。
