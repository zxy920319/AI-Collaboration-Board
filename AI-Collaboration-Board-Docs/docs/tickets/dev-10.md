# DEV-10 成果完成、父卡显式收口与重开

状态：done。类型：code。基线：0.14。完成门槛：本票成果及强制验收有证据，不代表产品或发布整体完成。

依赖：DEV-09
需求：FR-026、FR-034、FR-035、FR-036、FR-095、FR-097
验收：AT-012、AT-017、AT-018、AT-059、AT-061

## 实际实施进度（2026-12-05）

成果完成、父卡收口与重开主体已实现。

当前接收：原子完成、AC成果、显式父收口及重开失效逐项接收。其他票共享AT及发布仍独立开放。

证据位置（相对于项目仓库根目录）：`experiments/dev-10/README.md`。完整口径见[实施进度](../15-implementation-progress.md)。实施证据不自动勾选下方整票验收。

## 目的和边界

完成仅以可核验成果和验收为依据，父卡不随子卡自动 Done。

不使用 provider turn/completed 代替业务验收，不伪造父卡 execution。

## 输入、输出与开始条件

输入：[当前 PRD](../01-prd.md)、[验收矩阵](../08-acceptance.md)、[API 契约](../05-api-contract.md)和前置票已接收成果。涉及复盘/权威指令时同时遵守 [ADR-0006](../adr/0006-scoped-retrospective-documents.md) 与 [ADR-0007](../adr/0007-platform-project-instruction-authority.md)。
前置票：[DEV-09](dev-09.md)。

输出：原子 complete、成果/逐项 AC 记录、父级验收命令、收口失效与历史保留。

ready 表示依赖成果已接收、可开始；in_progress 表示已经实施或进入有界验证，尚未关闭整票验收；planned 表示本票完整实施/独立复核尚未开始。文档门槛只接受文档证据，软件验收须由实施票独立执行。现有健康检查、静态页面、模拟按钮和文档校验均不证明本票业务已实现。

## 强制验收与验证场景

- [x] 代码票缺仓库/base/result commit 或强制 AC fail/not_run 拒绝；general 票接受独立可验收正文。
- [x] 保存证据后模拟崩溃，票/事件/成果/幂等记录全有或全无；超时重试不重复完成。
- [x] 子卡全完成仍待父验收；缺任一条件拒绝收口；子卡重开/新增/恢复使祖先退出 Done，旧证据可读。
- [x] `POST /tickets/{ticket_id}/closure` 接受 owner 或经核验持本项目 `execution:complete` grant 的 session；缺权限、错 session、过期 context/后代签名均拒绝，不能伪造父 execution 或代替 owner 确认 merged。

逐项承担 AT-012、AT-017、AT-018、AT-059、AT-061；按验收矩阵保留输入、预期、观察、pass/fail/not_run 和证据位置，不因与其他票共有 AT 而省略本票责任。

## 验证入口与完成证据

在仓库根执行 `npm run typecheck`、`npm test`、`npm run build`；增加本票对应真实业务/故障场景后记录测试文件和运行命令。已有健康检查测试通过不覆盖本票；UI、安装和 provider 场景另按上文执行并记录截图或脱敏日志。

交付可定位 commit/文档修订、changed paths、接口和迁移说明、每项命令与结果、验收证据、未验证项及下游取得成果的方法。涉及本地数据需有迁移失败/回退结果；涉及 provider 需记版本和请求关联且去除秘密。不能把未跑或失败写为通过。

失败时保留用户输入和复现材料；依赖失败则停止受影响写入并记录阻断原因。不覆盖其他任务成果，不为通过验收降低原需求。只有证据接收后才更新完成状态；实施阶段不自动接收；本票当前接收以末尾逐项范围记录为准。

## 2026-12-02 阶段实证

已实现原子complete、逐AC依据、通用正文/代码commit成果、真实依赖结果引用、parent closure预检/显式验收与历史失效。9项API场景及6项真实HTTP/浏览器/Git场景通过，包含叶子与父卡保存证据后的故障回滚、session授权、全取消无假100%、重开保留记录。真实Git baseline/A/B及祖先关系保留在可复查bundle中。合并声明必须绑定当前context和仓库配置/整合目标；分支变化不再复用旧确认。证据见仓库 `experiments/dev-10/README.md` 及 `evidence`。provider观察仍unknown，部署及其他人工确认维度由DEV11接入，不将本阶段视为完整生产适配器或发布验收。


## 2026-12-07 逐项范围接收

本票强制场景与所承担AT职责已接收为done，输入/预期/观察/pass与准确证据见仓库根`docs/implementation-records/2026-12-07-domain-scope-acceptance.md`。历史阶段未关闭说明保留为当时状态；不由本票完成推断其他票、用户试跑或公开发布完成。
