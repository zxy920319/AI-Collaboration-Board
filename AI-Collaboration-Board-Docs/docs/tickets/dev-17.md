# DEV-17 本地安全、并发与端到端验收

状态：done。类型：code。基线：0.14。完成门槛：本票成果及强制验收有证据，不代表产品或发布整体完成。

依赖：DEV-13、DEV-14、DEV-16、DEV-24、DEV-25、DEV-26、DEV-27、DEV-28、DEV-29、DEV-30、DEV-31、DEV-19、DEV-20
需求：FR-001、FR-030、FR-034、FR-041、FR-060、FR-063、FR-082、FR-087、FR-115、FR-116
验收：AT-001、AT-008、AT-013、AT-016、AT-017、AT-021、AT-022、AT-023、AT-028、AT-030、AT-032、AT-033、AT-034、AT-035、AT-046、AT-051、AT-079、AT-080

## 历史实施进度（2026-12-06）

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


### 2026-12-07 Agent接手独立开发与真实验收

已补真实provider发送/续接/审批/问答/steer/单写者/丢回执对账，以及真实候选隔离安装生命周期；完整门槛及独立干净机/参考硬件/辅助技术仍未收口。 证据范围及故障边界见仓库根 `docs/implementation-records/2026-12-07-independent-follow-through.md`。真实安装与provider已由Agent接手，历史user_manual_review分工已更新，未验收项仍为not_run。

### 逐AT接收索引

本票全部AT的完整接收状态、已有证据及具体剩余范围，见仓库根`docs/implementation-records/2026-12-07-acceptance-ledger.json`对应ticket记录。本次局部pass只接受明确执行场景；不提升为未执行的完整AT或整票完成。最终构建/浏览器/安装证据已单独关联具体候选，VM结果待实际执行。


### 2026-12-07 独立Windows与性能后续接收

独立Windows11 Enterprise Evaluation26300、4vCPU/8GiB标准非管理员环境已实际执行。精确候选39d1d685（包身份见仓库根`experiments/dev-32/evidence/outline-reviewed-package-2026-12-07.json`）正常默认用户目录安装、随包Node、原生CLI初始化与隔离证明、重开、保数据卸载/重装均pass；原始第一票ID保留。真实host升级/回退/清理8项亦pass。数据目录参数遗漏是验收驱动错误，原始失败保留，修正驱动并断言实际失败原因后通过，未放松产品保护。

相同10项目/10万票/2万分类/120040事件、5授权身份/2窗口，结构索引与可见摘要补载后，项目导航首屏1571ms（复测1412ms），复测第二窗口1354ms、总读p9556ms、写26ms、并发读125ms/写147ms。但首次中文检索2188ms、原生冷启动含浏览器12262ms仍有差距，单独记录，不由总p95掩盖。证据`experiments/dev-32/evidence/outline-profile-2-clean-scale-2026-12-07.json`；诊断与后续修复见根`docs/implementation-records/2026-12-07-reference-performance.md`。

本次通过范围不含物理双击、真实下载安全提示、原生选择器、外部辅助技术、公开发布及完整安装到协作复盘组合闭环。逐AT新增pass/fail/not_run子场景在根验收台账中保留；整票不自动完成。


### 最终映射读取与指南交付复核

同程序4f6008a4实际参考VM：项目首屏1435ms、第二窗口1327ms、首次中文检索487ms（后续11–12ms），总读p9538ms/写25ms，并发读100ms/写122ms；完整原生冷启动10863ms仍留差距。每连接最多1GiB只读映射，不改变WAL/FULL、迁移或任何完整性校验。385 API/143 Web/33 Desktop与恢复旧凭据字节清理均pass；映射独立审查无新问题。证据sqlite-mapped-*。

指南修正候选仅修正指南和源码副本，3079文件与ZIP CRC、382源码快照已校验；全部程序/安装器/依赖/资产与已验VM程序字节相同。本机新位置真实安装、安装文件逐一校验及6浏览器检查pass；该最终ZIP重新VM复核尚在等待当前Windows UAC，原VM已正常关机，不写为该ZIP已在干净VM重新安装。交付方式也待用户选择，无提交/推送/公开发布。当前根候选复核文档与逐AT机器台账保留完整身份及范围。

## 2026-12-08 最终接收

本票已关闭。用户豁免和逐票接收依据见仓库根docs/implementation-records/2026-12-08-ticket-closeout.md。历史未跑/失败记录保持原值。
