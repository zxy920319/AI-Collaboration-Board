# DEV-17 本地安全、并发与端到端验收

状态：in_progress。类型：code。基线：0.14。完成门槛：本票成果及强制验收有证据，不代表产品或发布整体完成。

依赖：DEV-13、DEV-14、DEV-16、DEV-24、DEV-25、DEV-26、DEV-27、DEV-28、DEV-29、DEV-30、DEV-31、DEV-19、DEV-20
需求：FR-001、FR-030、FR-034、FR-041、FR-060、FR-063、FR-082、FR-087、FR-115、FR-116
验收：AT-001、AT-008、AT-013、AT-016、AT-017、AT-021、AT-022、AT-023、AT-028、AT-030、AT-032、AT-033、AT-034、AT-035、AT-046、AT-051、AT-079、AT-080

## 实际实施进度（2026-12-06）

已开始本地安全整合：历史同步幂等实际缺口4项失败已复现并修复，15项命令专项及341 API/125 web/18 desktop完整回归通过；包含权限撤销、并发等待者、原结果重放、真实文件数据库关闭重开及等待不持锁。本地阶段经独立审查及一次修复接收，15项专项通过；真实provider与安装验收已移交用户手动复核（not_run），不代表真实provider或整票验收完成。

未关闭：本阶段独立复核、跨模块整体验收、真实Codex/两目录及安装环境证据仍未关闭。依赖模块的本地阶段成果可供此有界验证使用，不把其未关闭整票验收豁免。

证据位置（相对于项目仓库根目录）：`experiments/dev-17/README.md`、`experiments/dev-17/evidence/local-integration.json`。完整口径见[实施进度](../15-implementation-progress.md)。本地子场景通过不自动勾选下方整票验收。

## 目的和边界

在完整本地系统上验证授权、事务与同 owner 继续工作，不以文档校验替代软件验收。

真实 provider 证据须注明版本和获授权测试目录；fixture 通过不能宣称外部已有桌面聊天可接管。

## 输入、输出与开始条件

输入：[当前 PRD](../01-prd.md)、[验收矩阵](../08-acceptance.md)、[API 契约](../05-api-contract.md)和前置票已接收成果。涉及复盘/权威指令时同时遵守 [ADR-0006](../adr/0006-scoped-retrospective-documents.md) 与 [ADR-0007](../adr/0007-platform-project-instruction-authority.md)。
前置票：[DEV-13](dev-13.md), [DEV-14](dev-14.md), [DEV-16](dev-16.md), [DEV-24](dev-24.md), [DEV-25](dev-25.md), [DEV-26](dev-26.md), [DEV-27](dev-27.md), [DEV-28](dev-28.md), [DEV-29](dev-29.md), [DEV-30](dev-30.md), [DEV-31](dev-31.md), [DEV-19](dev-19.md), [DEV-20](dev-20.md)。

输出：需求到回归证据表、安全与故障注入结果、两目录协作及真实 managed thread 端到端报告。

ready 表示依赖成果已接收、可开始；in_progress 表示已经实施或进入有界验证，尚未关闭整票验收；planned 表示本票完整实施/独立复核尚未开始。文档门槛只接受文档证据，软件验收须由实施票独立执行。现有健康检查、静态页面、模拟按钮和文档校验均不证明本票业务已实现。

## 强制验收与验证场景

- [ ] 执行 origin/Host/loopback/CSRF、撤销 token、路径越界、脚本正文、秘密日志和跨项目访问负例。
- [ ] 执行并发 start/依赖环/旧 epoch/旧 context/原子 complete、SQLite 重启与恢复演练。
- [ ] 完整走通提问→保存→同 thread 交回→可信事件→重启对账；无重复发送、归属不变、父卡不自动 Done。

逐项承担 AT-001、AT-008、AT-013、AT-016、AT-017、AT-021、AT-022、AT-023、AT-028、AT-030、AT-032、AT-033、AT-034、AT-035、AT-046、AT-051、AT-079、AT-080；按验收矩阵保留输入、预期、观察、pass/fail/not_run 和证据位置，不因与其他票共有 AT 而省略本票责任。

## 契约核对交接（2026-12-06）

GAP20-HISTORY-KEY：history/sync的机器契约现明确要求Idempotency-Key，但DEV20核对时路由未强制执行命令收据。现已补实现并通过本地50项整合，见仓库根`experiments/dev-17/README.md`；本地阶段经独立审查及一次修复接收，15项专项通过；真实provider与安装验收已移交用户手动复核（not_run）。由DEV-24实现、DEV-17验收，须先复现无/非法key、同key不同body、原结果重放及撤权负例，保持线程关联和无重复事件；详见[DEV-20差异记录](../17-dev20-local-contract-audit.md)。整项软件AT未计pass，不因文档审计通过关闭。

## 验证入口与完成证据

在仓库根执行 `npm run typecheck`、`npm test`、`npm run build`；增加本票对应真实业务/故障场景后记录测试文件和运行命令。已有健康检查测试通过不覆盖本票；UI、安装和 provider 场景另按上文执行并记录截图或脱敏日志。

交付可定位 commit/文档修订、changed paths、接口和迁移说明、每项命令与结果、验收证据、未验证项及下游取得成果的方法。涉及本地数据需有迁移失败/回退结果；涉及 provider 需记版本和请求关联且去除秘密。不能把未跑或失败写为通过。

失败时保留用户输入和复现材料；依赖失败则停止受影响写入并记录阻断原因。不覆盖其他任务成果，不为通过验收降低原需求。只有证据接收后才更新完成状态；本计划当前未宣称任何软件票完成。
