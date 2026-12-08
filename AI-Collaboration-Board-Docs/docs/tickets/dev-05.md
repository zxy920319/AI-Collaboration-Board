# DEV-05 权威 Instructions 发布与版本核对

状态：done。类型：code。基线：0.14。完成门槛：本票成果及强制验收有证据，不代表产品或发布整体完成。

依赖：DEV-04
需求：FR-040、FR-042、FR-110
验收：AT-021、AT-074

## 实际实施进度（2026-12-05）

权威 Instructions 发布与版本核对已实现。

当前接收：Instructions规范hash、owner发布、不可变历史与逐session核对逐项接收。其他票共享AT及发布仍独立开放。

证据位置（相对于项目仓库根目录）：`apps/api/test/instructions.test.ts`。完整口径见[实施进度](../15-implementation-progress.md)。实施证据不自动勾选下方整票验收。

## 目的和边界

平台保存唯一当前有效 Instructions，owner 发布并要求 session 分别核对。

仓库 AGENTS.md 只可按明确授权建立引用；不自动改写外部 AI 上下文。

## 输入、输出与开始条件

输入：[当前 PRD](../01-prd.md)、[验收矩阵](../08-acceptance.md)、[API 契约](../05-api-contract.md)和前置票已接收成果。涉及复盘/权威指令时同时遵守 [ADR-0006](../adr/0006-scoped-retrospective-documents.md) 与 [ADR-0007](../adr/0007-platform-project-instruction-authority.md)。
前置票：[DEV-04](dev-04.md)。

输出：草稿/发布/历史与确定 hash、当前指令查询、逐 session 确认和过期状态。

ready 表示依赖成果已接收、可开始；in_progress 表示已经实施或进入有界验证，尚未关闭整票验收；planned 表示本票完整实施/独立复核尚未开始。文档门槛只接受文档证据，软件验收须由实施票独立执行。现有健康检查、静态页面、模拟按钮和文档校验均不证明本票业务已实现。

## 强制验收与验证场景

- [x] LF/CRLF、中文与尾空格按契约规范计算可重放 hash；旧修订保持不可变。
- [x] AI 可提出变更但不能代替 owner 发布；发布后旧 ack 明确失效。
- [x] 显示当前版本与每个 session 最后核对版本；未读取、不在线和仅复制均不冒充已同步。

逐项承担 AT-021、AT-074；按验收矩阵保留输入、预期、观察、pass/fail/not_run 和证据位置，不因与其他票共有 AT 而省略本票责任。

## 验证入口与完成证据

在仓库根执行 `npm run typecheck`、`npm test`、`npm run build`；增加本票对应真实业务/故障场景后记录测试文件和运行命令。已有健康检查测试通过不覆盖本票；UI、安装和 provider 场景另按上文执行并记录截图或脱敏日志。

交付可定位 commit/文档修订、changed paths、接口和迁移说明、每项命令与结果、验收证据、未验证项及下游取得成果的方法。涉及本地数据需有迁移失败/回退结果；涉及 provider 需记版本和请求关联且去除秘密。不能把未跑或失败写为通过。

失败时保留用户输入和复现材料；依赖失败则停止受影响写入并记录阻断原因。不覆盖其他任务成果，不为通过验收降低原需求。只有证据接收后才更新完成状态；实施阶段不自动接收；本票当前接收以末尾逐项范围记录为准。

## 2026-12-01 实施证据（阶段记录）

owner Instructions原件、显式发布、不可变历史、LF/hash与草稿隔离已运行。HTTP测试 `apps/api/test/instructions.test.ts`；真实界面与重启结果 `experiments/dev-05/evidence/ui-results.json`（3场景）。逐session确认及AI拒绝发布的整体验收仍待DEV-06真实凭据/grant，不记为通过。


## 2026-12-07 逐项范围接收

本票强制场景与所承担AT职责已接收为done，输入/预期/观察/pass与准确证据见仓库根`docs/implementation-records/2026-12-07-domain-scope-acceptance.md`。历史阶段未关闭说明保留为当时状态；不由本票完成推断其他票、用户试跑或公开发布完成。
