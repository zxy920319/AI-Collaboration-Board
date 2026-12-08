# DEV-24 内嵌 Codex 对话、审批与运行事件

状态：done。类型：code。基线：0.14。关闭依据：用户明确豁免剩余验收；不表示未跑测试通过。

## 用户决定关闭（2026-12-07）

用户明确决定将本票直接标为done，不再执行剩余验收；后续迭代遇到实际问题再处理。未跑测试不记为通过。

本票不再保留待执行验收或主动修复任务。以下未勾选场景、未关闭描述及测试结果为历史记录，剩余验收要求已由用户豁免；不改写原始证据。

依赖：DEV-23、DEV-06、DEV-12
需求：FR-106、FR-108
验收：AT-070、AT-072

## 实际实施进度（2026-12-05）

内嵌对话、审批及事件的本地实现已具备。

未关闭：真实登录后的对话/审批/事件联合验收未完成；登录本身不等于验证通过。

证据位置（相对于项目仓库根目录）：`experiments/dev-24/README.md`。完整口径见[实施进度](../15-implementation-progress.md)。实施证据不自动勾选下方整票验收。

## 目的和边界

以本地 App Server adapter 提供任务内主对话入口和正确的 provider 审批通道。

不声称可接管任意桌面聊天；认证与能力失败清楚区分；turn 完成不修改任务完成状态。

## 输入、输出与开始条件

输入：[当前 PRD](../01-prd.md)、[验收矩阵](../08-acceptance.md)、[API 契约](../05-api-contract.md)和前置票已接收成果。涉及复盘/权威指令时同时遵守 [ADR-0006](../adr/0006-scoped-retrospective-documents.md) 与 [ADR-0007](../adr/0007-platform-project-instruction-authority.md)。
前置票：[DEV-23](dev-23.md), [DEV-06](dev-06.md), [DEV-12](dev-12.md)。

输出：能力化 session 绑定管理、历史分页/流式 item、输入/steer、审批/待回答 UI、可信 runtime 与最后观察时间。

ready 表示依赖成果已接收、可开始；in_progress 表示已经实施或进入有界验证，尚未关闭整票验收；planned 表示本票完整实施/独立复核尚未开始。文档门槛只接受文档证据，软件验收须由实施票独立执行。现有健康检查、静态页面、模拟按钮和文档校验均不证明本票业务已实现。

## 强制验收与验证场景

- [ ] 任务详情打开绑定 thread，桌面侧面板与窄屏独立视图可读写；刷新后绑定和历史可恢复。
- [ ] approval/用户输入按正确 request ID 回应，过期请求不可误发普通 prompt；busy 时明确选择追加本轮或等空闲。
- [ ] 第二写者拒绝或协调为只读；连接断开保留历史并标未知；仅链接的 session 保留打开/复制能力且禁用不支持发送。

逐项承担 AT-070、AT-072；按验收矩阵保留输入、预期、观察、pass/fail/not_run 和证据位置，不因与其他票共有 AT 而省略本票责任。

## 契约核对交接（2026-12-06）

GAP20-HISTORY-KEY：history/sync的机器契约现明确要求Idempotency-Key，但DEV20核对时路由未强制执行命令收据。现已补实现并通过本地50项整合，见仓库根`experiments/dev-17/README.md`；本地阶段经独立审查及一次修复接收，15项专项通过；真实provider与安装验收已移交用户手动复核（not_run）。由DEV-24实现、DEV-17验收，须先复现无/非法key、同key不同body、原结果重放及撤权负例，保持线程关联和无重复事件；详见[DEV-20差异记录](../17-dev20-local-contract-audit.md)。整项软件AT未计pass，不因文档审计通过关闭。

## 验证入口与完成证据

在仓库根执行 `npm run typecheck`、`npm test`、`npm run build`；增加本票对应真实业务/故障场景后记录测试文件和运行命令。已有健康检查测试通过不覆盖本票；UI、安装和 provider 场景另按上文执行并记录截图或脱敏日志。

交付可定位 commit/文档修订、changed paths、接口和迁移说明、每项命令与结果、验收证据、未验证项及下游取得成果的方法。涉及本地数据需有迁移失败/回退结果；涉及 provider 需记版本和请求关联且去除秘密。不能把未跑或失败写为通过。

失败时保留用户输入和复现材料；依赖失败则停止受影响写入并记录阻断原因。不覆盖其他任务成果，不为通过验收降低原需求。只有证据接收后才更新完成状态；本计划当前未宣称任何软件票完成。

## 2026-12-02 本地实施记录（进行中）

已接入固定0.172.0原生依赖、应用独立受保护CODEX_HOME、真实OS单写者、连接代次/原request路由、迁移21的受管绑定/消息/事件/请求/发送意图。owner原生目录选择不接受浏览器路径；绑定null创建本应用thread，非null只认本机registry。认证独立且显式，设备登录代码仅在受owner鉴权的内存/响应里，支持精确取消当前登录，不读取桌面认证。

发送前持久化意图，发帧前再次校验实际归属/epoch/当前snapshot/thread/目录/lease；数据库事务不跨provider等待。断线保留历史、最后可信观察和原输入，发送未知不盲重放。审批原件不完整、截断、只读目录或持续授权请求不可批准；拒绝及完整原问题回答不转普通prompt。模型一轮结束不修改票进度。

真实原生API已验证独立空thread创建、同key重放不多建thread、第二进程OS锁拒绝及实际应用重启unknown；真实界面已验证中文/组合输入、原生草稿重启、实际clipboard ID及390px独立对话。0.172.0的首消息前空thread重启可能不能resume；明确替代空对话只在服务端确认没有发送/未决输入或交互观察时开放，并保留不可变旧绑定。

代码仓库 `experiments/dev-24/evidence` 保留脱敏原生/API/界面证据；协议fixture单测与真实provider实测分列。**独立产品认证后的模型start/steer、实际审批/问题往返、人工目录选择仍未执行；本票未完成验收。** DEV23的旧实验往返不替代本产品路径证明。

### 目录隔离核查与安全门禁

实际命令标记证明：未配置Windows运行隔离时，legacy readOnly和单独命名权限均可能读取授权目录外标记；unelevated模式拒绝split-read，elevated报告updateRequired。没有执行官方setup，也没有因此降低隔离要求。旧api-results/ui-results为发现此问题前的基线，不能作为现有安全路径通过证据。

当前原生broker使用独立随机命名deny-by-default权限，验证inside/control/outside/junction后才允许建立或恢复thread；逐次写入仍检查当前目录证明。证明绑定连接，断开即失效；认证或caller确认均不能替代。目录政策显式排除本应用私有数据和桌面凭据目录，规范路径别名同样排除。

一次独立审查发现2项P1及1项P2，已以RED→GREEN单次修复：审批的扩展权限/远程环境/网络上下文和不支持的决定关闭批准；宽泛目录不能访问受保护桌面存储；回答未知后即时显示原请求核对入口，不必刷新页面。全套DEV01–14/26实际UI及DEV14审查回归通过。新增实际原生安全门禁2项、当前实际安全UI5项通过；回答retry另作明确合成UI协议fixture，不冒充真实provider往返。

官方Windows隔离配置会改变OS安全状态，待owner明确批准后才执行 `experiments/dev-24/configure-windows.mjs --configure-windows-isolation`。隔离正向验证、独立产品登录、模型/审批/提问往返和人工目录选择仍not_run；继续开发独立依赖业务。本票状态保持进行中，未获发布豁免。

### 已授权配置后的实际MXC验证

owner已明确允许官方Windows隔离配置。旧elevated配置请求实际拒绝，诊断要求`:root`读取权限；失败证据保留，未降低实际执行的目录要求。核对固定0.172.0后启用其明确支持的MXC模式，实际readiness ready，不使用不安全的legacy回退。原生12项读写/对照/越界/junction/受保护子目录及别名拒绝验证通过，另检查自有标记内容未被部分写入改变。

原生broker在创建thread前完成实际验证；认证/单写者/浏览器确认不能替代目录证明。MXC继承管道造成的实际退出超时已复现并修复：观察原生进程退出后再关闭所属管道，随后释放lease。当前安全路径原生API4项、实际界面6项通过，包括重启unknown、同key、实际clipboard及明确空对话替代；不是早期不安全路径证据。

`experiments/dev-24/evidence/mxc-results.json`、`scope-policy-results.json`和当前api/ui结果记录实际状态；发现问题前的证据另存，不删除失败。独立产品登录、真实模型start/steer/审批/提问往返仍未执行，不以DEV23旧实验替代。


### 2026-12-07 Agent接手独立开发与真实验收

真实认证模型发送、事件观察、原thread续接、busy steer、错误turn拒绝、原生单次批准和原生问答已通过。目录选择采用受控验收路径回调，原生picker与完整真实UI组合仍独立待验。 证据范围及故障边界见仓库根 `docs/implementation-records/2026-12-07-independent-follow-through.md`。真实安装与provider已由Agent接手，历史user_manual_review分工已更新，未验收项仍为not_run。

### 逐AT接收索引

本票全部AT的完整接收状态、已有证据及具体剩余范围，见仓库根`docs/implementation-records/2026-12-07-acceptance-ledger.json`对应ticket记录。本次局部pass只接受明确执行场景；不提升为未执行的完整AT或整票完成。最终构建/浏览器/安装证据已单独关联具体候选，VM结果待实际执行。
