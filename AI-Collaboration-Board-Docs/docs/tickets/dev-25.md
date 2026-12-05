# DEV-25 同 owner 决定保存、可靠交回与对账重试

状态：in_progress。类型：code。基线：0.14。完成门槛：本票成果及强制验收有证据，不代表产品或发布整体完成。

依赖：DEV-24、DEV-09、DEV-07
需求：FR-107
验收：AT-071

## 实际实施进度（2026-12-05）

保存决定、可靠交回及对账的本地实现已具备。

未关闭：真实原 thread 接收、断线对账和可靠交回验收未完成。

证据位置（相对于项目仓库根目录）：`experiments/dev-25/README.md`。完整口径见[实施进度](../15-implementation-progress.md)。实施证据不自动勾选下方整票验收。

## 目的和边界

让用户显式将已保存决定送回原 AI session，同时保持原 owner、execution 和任务进度。

本地 handback ID 不冒充 provider 幂等保证；busy、审批和 pending input 使用 DEV-24 的能力化正确路径。

## 输入、输出与开始条件

输入：[当前 PRD](../01-prd.md)、[验收矩阵](../08-acceptance.md)、[API 契约](../05-api-contract.md)和前置票已接收成果。涉及复盘/权威指令时同时遵守 [ADR-0006](../adr/0006-scoped-retrospective-documents.md) 与 [ADR-0007](../adr/0007-platform-project-instruction-authority.md)。
前置票：[DEV-24](dev-24.md), [DEV-09](dev-09.md), [DEV-07](dev-07.md)。

输出：任务决定记录、handback/outbox 状态机、绑定版本检查、关联 provider ID、重启对账/重试/复制恢复 UI。

ready 表示依赖成果已接收、可开始；in_progress 表示已经实施或进入有界验证，尚未关闭整票验收；planned 表示本票完整实施/独立复核尚未开始。文档门槛只接受文档证据，软件验收须由实施票独立执行。现有健康检查、静态页面、模拟按钮和文档校验均不证明本票业务已实现。

## 强制验收与验证场景

- [ ] 仅保存不发送且未送达仍需关注；保存并交回先持久化，再向绑定原 thread 显式发送，不能调用释放/换负责人接口。
- [ ] 提交前核对 owner/epoch、thread、目录、Instructions/Spec 和问题版本；并发变化拒绝并保留决定草稿。
- [ ] 发送前/后模拟断线和进程崩溃；确定未发送可重试，结果未知先对账且不盲目重复；已接受不等于已理解或 Done。

逐项承担 AT-071；按验收矩阵保留输入、预期、观察、pass/fail/not_run 和证据位置，不因与其他票共有 AT 而省略本票责任。

## 验证入口与完成证据

在仓库根执行 `npm run typecheck`、`npm test`、`npm run build`；增加本票对应真实业务/故障场景后记录测试文件和运行命令。已有健康检查测试通过不覆盖本票；UI、安装和 provider 场景另按上文执行并记录截图或脱敏日志。

交付可定位 commit/文档修订、changed paths、接口和迁移说明、每项命令与结果、验收证据、未验证项及下游取得成果的方法。涉及本地数据需有迁移失败/回退结果；涉及 provider 需记版本和请求关联且去除秘密。不能把未跑或失败写为通过。

失败时保留用户输入和复现材料；依赖失败则停止受影响写入并记录阻断原因。不覆盖其他任务成果，不为通过验收降低原需求。只有证据接收后才更新完成状态；本计划当前未宣称任何软件票完成。


## 2026-12-03 本地阶段成果（未宣称全部强制验收通过）

本地不可变决定、原session绑定/outbox、explicit known-unsent重试、只读精确对账、独立窗口原生草稿与移动界面已实现。迁移23新增不可变decisions/activity，1–22冻结；失败回滚/重试保留旧校验和。计划 `docs/superpowers/plans/2026-12-03-decision-handback.md`，证据入口 `experiments/dev-25/README.md`。

API/SQLite故障测试及真实UI覆盖仅保存零provider/零业务变更、原文/版本、保存和帧前双重绑定核对、丢失确认unknown禁重复、同key已知未发重试、worker fencing、错误turn/额外内容拒绝、空历史仍unknown、重启/双窗口草稿与原请求、提交后输入、旧页轮询保持。10项实际应用/Edge场景和3项明确provider-fixture投递界面场景分别记录；一次独立审查后已修复8类重要问题，未把fixture当作live。

真实独立登录后native start/steer、approval/input、进程崩溃及live对账仍not_run，须另取实际provider证据。DEV21干净测试机用户跳过不改为通过；本票本地成果不代表发布/整体产品完成。
