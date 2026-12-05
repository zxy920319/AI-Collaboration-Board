# DEV-08 原子认领、目录互斥与活跃票拆分

状态：in_progress。类型：code。基线：0.14。完成门槛：本票成果及强制验收有证据，不代表产品或发布整体完成。

依赖：DEV-07、DEV-26
需求：FR-024、FR-030、FR-041、FR-094、FR-099、FR-109
验收：AT-013、AT-022、AT-023、AT-058、AT-063、AT-073

## 实际实施进度（2026-12-05）

认领、目录互斥与活跃票原子拆分已实现。

未关闭：真实 provider/目录联合验收与最终汇总待关闭。

证据位置（相对于项目仓库根目录）：`experiments/dev-08/README.md`。完整口径见[实施进度](../15-implementation-progress.md)。实施证据不自动勾选下方整票验收。

## 目的和边界

保证同一叶子只有一个 active execution，并安全拆分已有工作。

平台结束执行归属不等于终止外部进程；父子不能同时直接执行。

## 输入、输出与开始条件

输入：[当前 PRD](../01-prd.md)、[验收矩阵](../08-acceptance.md)、[API 契约](../05-api-contract.md)和前置票已接收成果。涉及复盘/权威指令时同时遵守 [ADR-0006](../adr/0006-scoped-retrospective-documents.md) 与 [ADR-0007](../adr/0007-platform-project-instruction-authority.md)。
前置票：[DEV-07](dev-07.md), [DEV-26](dev-26.md)。

输出：SQLite 事务 start、assignment epoch、项目/主机/目录占用、停止并拆分命令。

ready 表示依赖成果已接收、可开始；in_progress 表示已经实施或进入有界验证，尚未关闭整票验收；planned 表示本票完整实施/独立复核尚未开始。文档门槛只接受文档证据，软件验收须由实施票独立执行。现有健康检查、静态页面、模拟按钮和文档校验均不证明本票业务已实现。

## 强制验收与验证场景

- [ ] start 前核对项目固定工具 manifest 与本 session 环境；必需项缺失、版本错误或待认证时不能虚报 ready，明确返回缺口并保留任务。

- [ ] 20 次不同幂等键并发 start 恰好一个成功；同键重试返回同执行。
- [ ] 同仓库不同目录可并行，同主机同目录拒绝第二个执行；过时不自动释放。
- [ ] 只有当前执行者或 owner 可停止并拆分；故障全回滚，成功递增 epoch，父卡不再可执行且旧写入拒绝。

逐项承担 AT-013、AT-022、AT-023、AT-058、AT-063、AT-073；按验收矩阵保留输入、预期、观察、pass/fail/not_run 和证据位置，不因与其他票共有 AT 而省略本票责任。

## 原子拆分接口责任

实现 `POST /tickets/{ticket_id}/split` 的 `SplitRequest` / `SplitResultResponse`。除当前执行 session 的规划/执行权限或 owner 授权外，必须校验 ticket ETag、旧 execution/epoch、当前 context 和幂等键。停止、释放 claim、epoch 递增、父卡转聚合和所有子卡创建同事务；注入任一子卡失败时全部回滚，旧执行仍有效。同 key 重放返回同一组子卡。普通建卡不能把 active 叶子直接转换为父卡。由 AT-058 提供真实数据库及 HTTP 证据。

## 验证入口与完成证据

在仓库根执行 `npm run typecheck`、`npm test`、`npm run build`；增加本票对应真实业务/故障场景后记录测试文件和运行命令。已有健康检查测试通过不覆盖本票；UI、安装和 provider 场景另按上文执行并记录截图或脱敏日志。

交付可定位 commit/文档修订、changed paths、接口和迁移说明、每项命令与结果、验收证据、未验证项及下游取得成果的方法。涉及本地数据需有迁移失败/回退结果；涉及 provider 需记版本和请求关联且去除秘密。不能把未跑或失败写为通过。

失败时保留用户输入和复现材料；依赖失败则停止受影响写入并记录阻断原因。不覆盖其他任务成果，不为通过验收降低原需求。只有证据接收后才更新完成状态；本计划当前未宣称任何软件票完成。
