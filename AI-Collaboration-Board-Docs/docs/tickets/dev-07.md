# DEV-07 祖先上下文、版本快照和按需读取

状态：in_progress。类型：code。基线：0.14。完成门槛：本票成果及强制验收有证据，不代表产品或发布整体完成。

依赖：DEV-05、DEV-06
需求：FR-025、FR-040、FR-041、FR-042、FR-043、FR-070、FR-071、FR-072、FR-100
验收：AT-011、AT-021、AT-024、AT-036、AT-037、AT-038、AT-064

## 实际实施进度（2026-12-05）

上下文快照、版本核对与按需读取已实现。

未关闭：票据验收汇总与真实 provider 连续性待关闭。

证据位置（相对于项目仓库根目录）：`docs/implementation-records/2026-12-02-authority-document-pages.md`。完整口径见[实施进度](../15-implementation-progress.md)。实施证据不自动勾选下方整票验收。

## 目的和边界

提供足够执行和验收的最小权威上下文，包含祖先约束并按影响使旧快照失效。

用户明确要求优先于经验建议，工具限制如实记录；不把建议当强制规则。

## 输入、输出与开始条件

输入：[当前 PRD](../01-prd.md)、[验收矩阵](../08-acceptance.md)、[API 契约](../05-api-contract.md)和前置票已接收成果。涉及复盘/权威指令时同时遵守 [ADR-0006](../adr/0006-scoped-retrospective-documents.md) 与 [ADR-0007](../adr/0007-platform-project-instruction-authority.md)。
前置票：[DEV-05](dev-05.md), [DEV-06](dev-06.md)。

输出：context/changes 条件读取、绑定修订的 ack、祖先约束和依赖成果摘要、范围化引用。

ready 表示依赖成果已接收、可开始；in_progress 表示已经实施或进入有界验证，尚未关闭整票验收；planned 表示本票完整实施/独立复核尚未开始。文档门槛只接受文档证据，软件验收须由实施票独立执行。现有健康检查、静态页面、模拟按钮和文档校验均不证明本票业务已实现。

## 强制验收与验证场景

- [ ] 孙卡读取包含必要父级范围与完整验收；无关历史不注入，超限提示拆分而非截断。
- [ ] 发布 Instructions、相关 Spec/父约束或依赖成果变化后，旧快照完成被拒，进展可留存并标旧。
- [ ] 越权游标与 ETag 不泄漏其他项目；按需读取和 304 保留授权检查；仓库说明引用其实际版本。

逐项承担 AT-011、AT-021、AT-024、AT-036、AT-037、AT-038、AT-064；按验收矩阵保留输入、预期、观察、pass/fail/not_run 和证据位置，不因与其他票共有 AT 而省略本票责任。

## 验证入口与完成证据

在仓库根执行 `npm run typecheck`、`npm test`、`npm run build`；增加本票对应真实业务/故障场景后记录测试文件和运行命令。已有健康检查测试通过不覆盖本票；UI、安装和 provider 场景另按上文执行并记录截图或脱敏日志。

交付可定位 commit/文档修订、changed paths、接口和迁移说明、每项命令与结果、验收证据、未验证项及下游取得成果的方法。涉及本地数据需有迁移失败/回退结果；涉及 provider 需记版本和请求关联且去除秘密。不能把未跑或失败写为通过。

失败时保留用户输入和复现材料；依赖失败则停止受影响写入并记录阻断原因。不覆盖其他任务成果，不为通过验收降低原需求。只有证据接收后才更新完成状态；本计划当前未宣称任何软件票完成。

## 2026-12-01 实施证据（阶段记录）

祖先约束、发布来源、不可变context及changes、Unicode码点/UTF-8确定哈希、独立仓库配置修订与512KiB上限已运行。HTTP回归 `apps/api/test/context.test.ts`，跨语言fixture `experiments/dev-07/canonical-fixtures.json` 与 `verify-canonical.py`；真实界面/390px/重启/失效预览证据 `experiments/dev-07/evidence/ui-results.json`（8场景）。独立审查六项发现已修复并有失败先行回归。execution绑定ack、真实完成记录及start/complete共享验收仍需DEV-08，不记作已通过。
