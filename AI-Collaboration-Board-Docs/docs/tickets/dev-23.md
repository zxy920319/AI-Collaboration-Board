# DEV-23 Codex App Server 兼容性与单写者实验

状态：done。类型：code。基线：0.14。关闭依据：用户明确豁免剩余验收；不表示未跑测试通过。

## 用户决定关闭（2026-12-07）

用户明确决定将本票直接标为done，不再执行剩余验收；后续迭代遇到实际问题再处理。未跑测试不记为通过。

本票不再保留待执行验收或主动修复任务。以下未勾选场景、未关闭描述及测试结果为历史记录，剩余验收要求已由用户豁免；不改写原始证据。

依赖：无
需求：FR-106、FR-108、FR-116
验收：AT-070、AT-072、AT-080

## 实际实施进度（2026-12-05）

Codex 协议兼容与单写者已有实验记录。

未关闭：真实 provider 对话、审批和续接的完整验收待关闭。

证据位置（相对于项目仓库根目录）：`experiments/dev-23/README.md`。完整口径见[实施进度](../15-implementation-progress.md)。实施证据不自动勾选下方整票验收。

## 目的和边界

在开发聊天组件前证明支持的 App Server 协议和本应用管理 thread 的完整往返。

必须基于实际支持版本并保留官方协议依据；不可假设官方 iframe 或猜测 codex:// 指定聊天深链。

## 输入、输出与开始条件

输入：[当前 PRD](../01-prd.md)、[验收矩阵](../08-acceptance.md)、[API 契约](../05-api-contract.md)和前置票已接收成果。涉及复盘/权威指令时同时遵守 [ADR-0006](../adr/0006-scoped-retrospective-documents.md) 与 [ADR-0007](../adr/0007-platform-project-instruction-authority.md)。
前置票：无。

输出：建议预算两工作日的版本矩阵、适配器请求/事件 transcript、能力声明、managed/imported 区分、失败和单写者策略。

ready 表示依赖成果已接收、可开始；in_progress 表示已经实施或进入有界验证，尚未关闭整票验收；planned 表示本票完整实施/独立复核尚未开始。文档门槛只接受文档证据，软件验收须由实施票独立执行。现有健康检查、静态页面、模拟按钮和文档校验均不证明本票业务已实现。

## 强制验收与验证场景

- [ ] 在获授权空测试目录创建 managed thread，读历史、发起 turn、收到问题并继续同 thread；记录 thread/turn/request ID 和脱敏事件。
- [ ] 验证 idle turn/start、busy expectedTurnId steer、工具 approval 和输入 request 响应；旧 request、busy 不支持与并发客户端明确失败。
- [ ] 断线后恢复历史并对账未知发送；外部桌面已有 thread 导入/原应用打开单独验证，未证实能力关闭。

逐项承担 AT-070、AT-072、AT-080；按验收矩阵保留输入、预期、观察、pass/fail/not_run 和证据位置，不因与其他票共有 AT 而省略本票责任。

## 验证入口与完成证据

按上述实验场景记录实际安装/adapter 命令、工具版本、隔离目录、脱敏输出和复现步骤；若试验修改源码，执行根目录 `npm run typecheck`、`npm test`、`npm run build`。不得以 fixture 代替指定的真实运行证据。

交付可定位 commit/文档修订、changed paths、接口和迁移说明、每项命令与结果、验收证据、未验证项及下游取得成果的方法。涉及本地数据需有迁移失败/回退结果；涉及 provider 需记版本和请求关联且去除秘密。不能把未跑或失败写为通过。

失败时保留用户输入和复现材料；依赖失败则停止受影响写入并记录阻断原因。不覆盖其他任务成果，不为通过验收降低原需求。只有证据接收后才更新完成状态；本计划当前未宣称任何软件票完成。

## 2026-12-01 执行记录

真实CLI 0.167.0/0.172.0已运行；managed同thread往返、输入request、工具审批实际执行、busy steer、历史恢复、未知发送边界及本地跨进程锁已取证。外部桌面导入/打开与绕过adapter的写者隔离未证实，能力关闭。仓库报告：`experiments/dev-23/README.md`。不改done。


### 2026-12-07 Agent接手独立开发与真实验收

专用认证真实App Server初始化、受管绑定、单写者竞争及释放、原thread重启续接已通过；协议可选execpolicy建议和local环境标记的单次批准兼容已修复。整票其余场景仍开放。 证据范围及故障边界见仓库根 `docs/implementation-records/2026-12-07-independent-follow-through.md`。真实安装与provider已由Agent接手，历史user_manual_review分工已更新，未验收项仍为not_run。

### 逐AT接收索引

本票全部AT的完整接收状态、已有证据及具体剩余范围，见仓库根`docs/implementation-records/2026-12-07-acceptance-ledger.json`对应ticket记录。本次局部pass只接受明确执行场景；不提升为未执行的完整AT或整票完成。最终构建/浏览器/安装证据已单独关联具体候选，VM结果待实际执行。


### 2026-12-07 独立Windows与性能后续接收

独立Windows11 Enterprise Evaluation26300、4vCPU/8GiB标准非管理员环境已实际执行。精确候选39d1d685（包身份见仓库根`experiments/dev-32/evidence/outline-reviewed-package-2026-12-07.json`）正常默认用户目录安装、随包Node、原生CLI初始化与隔离证明、重开、保数据卸载/重装均pass；原始第一票ID保留。真实host升级/回退/清理8项亦pass。数据目录参数遗漏是验收驱动错误，原始失败保留，修正驱动并断言实际失败原因后通过，未放松产品保护。

相同10项目/10万票/2万分类/120040事件、5授权身份/2窗口，结构索引与可见摘要补载后，项目导航首屏1571ms（复测1412ms），复测第二窗口1354ms、总读p9556ms、写26ms、并发读125ms/写147ms。但首次中文检索2188ms、原生冷启动含浏览器12262ms仍有差距，单独记录，不由总p95掩盖。证据`experiments/dev-32/evidence/outline-profile-2-clean-scale-2026-12-07.json`；诊断与后续修复见根`docs/implementation-records/2026-12-07-reference-performance.md`。

本次通过范围不含物理双击、真实下载安全提示、原生选择器、外部辅助技术、公开发布及完整安装到协作复盘组合闭环。逐AT新增pass/fail/not_run子场景在根验收台账中保留；整票不自动完成。


### 最终映射读取与指南交付复核

同程序4f6008a4实际参考VM：项目首屏1435ms、第二窗口1327ms、首次中文检索487ms（后续11–12ms），总读p9538ms/写25ms，并发读100ms/写122ms；完整原生冷启动10863ms仍留差距。每连接最多1GiB只读映射，不改变WAL/FULL、迁移或任何完整性校验。385 API/143 Web/33 Desktop与恢复旧凭据字节清理均pass；映射独立审查无新问题。证据sqlite-mapped-*。

指南修正候选仅修正指南和源码副本，3079文件与ZIP CRC、382源码快照已校验；全部程序/安装器/依赖/资产与已验VM程序字节相同。本机新位置真实安装、安装文件逐一校验及6浏览器检查pass；该最终ZIP重新VM复核尚在等待当前Windows UAC，原VM已正常关机，不写为该ZIP已在干净VM重新安装。交付方式也待用户选择，无提交/推送/公开发布。当前根候选复核文档与逐AT机器台账保留完整身份及范围。
