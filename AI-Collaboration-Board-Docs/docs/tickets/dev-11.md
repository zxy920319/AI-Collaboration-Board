# DEV-11 人工验收、合并和发布来源确认

状态：done。类型：code。基线：0.14。完成门槛：本票成果及强制验收有证据，不代表产品或发布整体完成。

依赖：DEV-10
需求：FR-036、FR-037
验收：AT-019、AT-020

## 实际实施进度（2026-12-05）

人工验收、合并和发布来源确认已实现。

当前接收：精确commit来源、owner确认与审核拒绝原子重开逐项接收。其他票共享AT及发布仍独立开放。

证据位置（相对于项目仓库根目录）：`experiments/dev-11/README.md`。完整口径见[实施进度](../15-implementation-progress.md)。实施证据不自动勾选下方整票验收。

## 目的和边界

将成果完成与 owner 审核、进入集成分支、发布观察分开记录。

不引入托管部署流水线前置要求；发布状态只是有来源的独立记录。

## 输入、输出与开始条件

输入：[当前 PRD](../01-prd.md)、[验收矩阵](../08-acceptance.md)、[API 契约](../05-api-contract.md)和前置票已接收成果。涉及复盘/权威指令时同时遵守 [ADR-0006](../adr/0006-scoped-retrospective-documents.md) 与 [ADR-0007](../adr/0007-platform-project-instruction-authority.md)。
前置票：[DEV-10](dev-10.md)。

输出：独立 review/integration/deployment 状态与来源、owner 确认和拒绝重开操作。

ready 表示依赖成果已接收、可开始；in_progress 表示已经实施或进入有界验证，尚未关闭整票验收；planned 表示本票完整实施/独立复核尚未开始。文档门槛只接受文档证据，软件验收须由实施票独立执行。现有健康检查、静态页面、模拟按钮和文档校验均不证明本票业务已实现。

## 强制验收与验证场景

- [x] work_completed 默认可 Done 且标未合并；merged 门槛仅在 owner 确认指定 commit/分支后通过。
- [x] AI 自报不能写 confirmed，owner 确认有审计；错 commit 不通过。
- [x] 拒绝审核要求同事务显式重开，不留下 done+rejected；首版不提供 deployed 完成门槛。

逐项承担 AT-019、AT-020；按验收矩阵保留输入、预期、观察、pass/fail/not_run 和证据位置，不因与其他票共有 AT 而省略本票责任。

## 验证入口与完成证据

在仓库根执行 `npm run typecheck`、`npm test`、`npm run build`；增加本票对应真实业务/故障场景后记录测试文件和运行命令。已有健康检查测试通过不覆盖本票；UI、安装和 provider 场景另按上文执行并记录截图或脱敏日志。

交付可定位 commit/文档修订、changed paths、接口和迁移说明、每项命令与结果、验收证据、未验证项及下游取得成果的方法。涉及本地数据需有迁移失败/回退结果；涉及 provider 需记版本和请求关联且去除秘密。不能把未跑或失败写为通过。

失败时保留用户输入和复现材料；依赖失败则停止受影响写入并记录阻断原因。不覆盖其他任务成果，不为通过验收降低原需求。只有证据接收后才更新完成状态；实施阶段不自动接收；本票当前接收以末尾逐项范围记录为准。

## 2026-12-02 阶段实证

已实现来源明确的自报、owner确认/有原因撤销、精确execution/completion/commit/整合目标绑定，以及拒绝审核与重开的同事务操作。5项API场景及14项真实浏览器/HTTP/Git场景通过，包含已结束session独立凭据补报、真实本地预览观察、人工确认优先级、撤销、重开、新成果隔离、草稿目标变化和重启。保留不可变成果与来源历史；元数据视图版本/分页签名覆盖当前性变化。证据见仓库 `experiments/dev-11/README.md` 及 `evidence`。远程生产部署为not_run；本地预览实证不代表生产发布。provider运行仍为unknown，不由来源自报推断。


## 2026-12-07 逐项范围接收

本票强制场景与所承担AT职责已接收为done，输入/预期/观察/pass与准确证据见仓库根`docs/implementation-records/2026-12-07-domain-scope-acceptance.md`。历史阶段未关闭说明保留为当时状态；不由本票完成推断其他票、用户试跑或公开发布完成。
