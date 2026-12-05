# DEV-23 Codex App Server 兼容性与单写者实验

状态：in_progress。类型：spike。基线：0.14。完成门槛：本票成果及强制验收有证据，不代表产品或发布整体完成。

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
