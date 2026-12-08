# 当前实施进度

2026-12-08接收32张done，0张in_progress。剩余六票接收及用户明确豁免见仓库根docs/implementation-records/2026-12-08-ticket-closeout.md。以下2026-12-07状态保留为历史。

当前状态（2026-12-07，用户最终关闭决定）：26 张 done、6 张 in_progress。其中 11 张由用户明确豁免剩余验收直接关闭；未执行的验收不改写为通过。剩余 DEV-14、17、18、21、26、32。本轮停止，不扩票、不加功能。下文早期计数和阶段进展保留为历史。

更新：2026-12-07，Europe/London。此页与票据机器索引同步；原始需求、依赖和验收责任不变。

用户已冻结整个项目全部ticket范围：不扩票、不新增票、不加功能。本轮仅完成现有改动的必要回归、证据收口和归档，随后停止；后续功能须有用户新的明确指令。见仓库docs/implementation-records/2026-12-07-scope-freeze-and-archive.md。

## 如何读进度

当前32张票：17张in_progress、0张planned、15张done。done包括DEV19/20文档接收与13张软件票的职责范围接收。没有批量关闭缺证据的票，也不以票数换算完成率。

区分三个层次：主体已实现、本地场景有证据、整票强制验收已关闭。前两项不等于第三项，更不等于可公开发布。现有本地证据保存在项目仓库的 experiments、docs/implementation-records 和自动化测试中；下表位置均相对于仓库根目录。

## 剩余工作估计

此前60%–70%为12月5日工程粗估，不继续当作当前实测完成率。当前以逐AT证据及具体缺口推进，详见仓库根`docs/implementation-records/2026-12-07-acceptance-ledger.json`。

当前已补真实Codex发送/续接/审批/问答/steer/单写者/崩溃及丢回执只读对账，DEV25已接收；真实完整候选安装、升级、回退、保数据卸载/重装已在本机隔离目录通过。DEV28两项保留次要反馈问题及代码完成枚举提交问题已修复；独立VM标准用户安装已实际通过；外部读屏、原生选择器、参考性能剩余差距、正式发布和用户试跑仍分别开放。安装态规模重开上限错误也已修复；本机首屏2567ms略超2500ms目标，保留差距。

前一阶段完整检查为393 API、143 Web、39 Desktop，类型/构建/139操作与298命名schema检查通过。本轮原生同步阶段414 API/146 Web/39 Desktop与142操作/302命名schema完整门禁已通过；随后图投影合并的最终门禁415 API/146 Web/39 Desktop与142接口/302命名schema全部通过；本轮不再扩展范围。180个既有核心/领域浏览器场景分别由19条成功命令执行；另DEV24的6个业务场景通过但临时文件清理超时，整命令不计pass。精确最终包、安装态6项代码/Git、6项界面及8项生命周期证据见experiments/dev-32/evidence。包内规范为构建时快照，随后追加的验收接收单单独归档，不改变包内实现。

## 每票实际状态

| 票据 | 状态 | 已取得的成果 | 尚未关闭 | 证据位置 |
|---|---|---|---|---|
| [DEV-01](tickets/dev-01.md) | done | Projects首页、双项目隔离、真实重开与owner授权逐项接收 | 完整安装/界面/发布责任独立 | `docs/implementation-records/2026-12-07-foundation-scope-acceptance.md` |
| [DEV-02](tickets/dev-02.md) | done | 分类树、嵌套结构、原子移动/归档与精确叶子聚合逐项接收 | 共享AT其他责任、用户试跑和发布独立开放 | `docs/implementation-records/2026-12-07-domain-scope-acceptance.md` |
| [DEV-03](tickets/dev-03.md) | done | 任务准备、并发依赖、规划授权及旧context完成门槛逐项接收 | 共享AT其他责任、用户试跑和发布独立开放 | `docs/implementation-records/2026-12-07-domain-scope-acceptance.md` |
| [DEV-04](tickets/dev-04.md) | done | Spec来源/修订/发布/引用逐项接收 | 其他票共享AT与发布仍独立开放 | `docs/implementation-records/2026-12-07-dev04-acceptance.md` |
| [DEV-05](tickets/dev-05.md) | done | Instructions规范hash、owner发布、不可变历史与逐session核对逐项接收 | 共享AT其他责任、用户试跑和发布独立开放 | `docs/implementation-records/2026-12-07-domain-scope-acceptance.md` |
| [DEV-06](tickets/dev-06.md) | done | token/grant与三个session并发工作身份隔离逐项接收 | 共享AT其他责任、用户试跑和发布独立开放 | `docs/implementation-records/2026-12-07-execution-scope-acceptance.md` |
| [DEV-07](tickets/dev-07.md) | done | 上下文快照、版本核对与按需读取已实现 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `docs/implementation-records/2026-12-02-authority-document-pages.md` |
| [DEV-08](tickets/dev-08.md) | done | 原子认领/开始、目录互斥、工具就绪门槛与拆分逐项接收 | 共享AT其他责任、用户试跑和发布独立开放 | `docs/implementation-records/2026-12-07-execution-scope-acceptance.md` |
| [DEV-09](tickets/dev-09.md) | done | 进展时间/来源、阻塞恢复、显式停止与交接逐项接收 | 共享AT其他责任、用户试跑和发布独立开放 | `docs/implementation-records/2026-12-07-execution-scope-acceptance.md` |
| [DEV-10](tickets/dev-10.md) | done | 原子完成、AC成果、显式父收口及重开失效逐项接收 | 共享AT其他责任、用户试跑和发布独立开放 | `docs/implementation-records/2026-12-07-domain-scope-acceptance.md` |
| [DEV-11](tickets/dev-11.md) | done | 精确commit来源、owner确认与审核拒绝原子重开逐项接收 | 共享AT其他责任、用户试跑和发布独立开放 | `docs/implementation-records/2026-12-07-domain-scope-acceptance.md` |
| [DEV-12](tickets/dev-12.md) | done | 嵌套三栏、详情、冲突与手机流程主体已实现 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `docs/implementation-records/2026-12-02-board-scope-order.md` |
| [DEV-13](tickets/dev-13.md) | done | 页面/版本/安全复制/真实ack显示逐项接收，12项本次浏览器通过 | 本票范围无待办；其他共享AT及发布仍由对应票接收 | `docs/implementation-records/2026-12-07-dev13-acceptance.md` |
| [DEV-14](tickets/dev-14.md) | in_progress | 搜索、活动记录与游标同步已实现 | 参考硬件性能、真实运行观察联合验收与汇总待关闭 | `experiments/dev-14/README.md` |
| [DEV-15](tickets/dev-15.md) | done | 导出与逻辑恢复已完成独立审查修复和本地阶段验证 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `experiments/dev-15/README.md` |
| [DEV-16](tickets/dev-16.md) | done | 一致备份/隔离恢复及升级点显式归档/取回经独立审查修复接收；完整370 API/133 web/31 desktop通过 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `experiments/dev-16/README.md` |
| [DEV-17](tickets/dev-17.md) | in_progress | 历史同步幂等经独立审查及一次修复接收，15项专项与完整回归通过 | 整体验收仍未关闭；真实provider及安装/干净机由用户手动复核（not_run） | `experiments/dev-17/README.md` |
| [DEV-18](tickets/dev-18.md) | in_progress | 中英安装/升级/恢复/卸载指南与独立标准用户安装子项已有证据 | 依赖整体验收、物理双击和用户试跑 | `AI-Collaboration-Board-Docs/docs/tickets/dev-18.md` |
| [DEV-19](tickets/dev-19.md) | done | 0.14文档差异及FR/AT代码责任经独立复核接收，5项审计漏检已修复 | 仅文档接收；2项次要问题保留，软件AT由code票独立验收，历史同步幂等交DEV24/17 | `docs/implementation-records/2026-12-06-contract-baseline-audit.md` |
| [DEV-20](tickets/dev-20.md) | done | 0.14文档差异及FR/AT代码责任经独立复核接收，5项审计漏检已修复 | 仅文档接收；2项次要问题保留，软件AT由code票独立验收，历史同步幂等交DEV24/17 | `docs/implementation-records/2026-12-06-contract-baseline-audit.md` |
| [DEV-21](tickets/dev-21.md) | in_progress | 安装与桌面外壳有实际实验记录 | 干净 Windows 验证由用户选择跳过；不计为通过；生产分发验收仍未完成 | `experiments/dev-21/README.md` |
| [DEV-22](tickets/dev-22.md) | done | 回环服务、目录/凭据安全及SQLite事务迁移逐项接收 | 完整安装/界面/发布责任独立 | `docs/implementation-records/2026-12-07-foundation-scope-acceptance.md` |
| [DEV-23](tickets/dev-23.md) | done | Codex 协议兼容与单写者已有实验记录 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `experiments/dev-23/README.md` |
| [DEV-24](tickets/dev-24.md) | done | 内嵌对话、审批及事件的本地实现已具备 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `experiments/dev-24/README.md` |
| [DEV-25](tickets/dev-25.md) | done | 决定保存/原thread交回/重开恢复/防重复逐项接收 | 本票范围无待办；reply无采纳回执仍保持unknown | `docs/implementation-records/2026-12-07-dev25-acceptance.md` |
| [DEV-26](tickets/dev-26.md) | in_progress | 逐项授权静态工具同步、只读对账、真实Skill/MCP及原ID刷新通过 | OAuth登录/凭据代理未实现；新候选安装/参考性能独立开放 | `docs/implementation-records/2026-12-07-native-tool-sync-acceptance.md` |
| [DEV-27](tickets/dev-27.md) | done | 参考资料、附件和来源关联主体已实现 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `experiments/dev-27/README.md` |
| [DEV-28](tickets/dev-28.md) | done | 中英与无障碍本地阶段经独立审查及一轮实质修复接收，53项实际窗口与6项受控场景通过 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `experiments/dev-28/README.md` |
| [DEV-29](tickets/dev-29.md) | done | 跨层需关注筛选与手机直接处理主体已实现 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `experiments/dev-29/README.md` |
| [DEV-30](tickets/dev-30.md) | done | 关联复盘、经验审批和落实已通过本地阶段审查 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `docs/implementation-records/2026-12-03-retrospective-candidates.md` |
| [DEV-31](tickets/dev-31.md) | done | 摄影背景、遮罩和持久化已通过本地阶段审查 | 用户明确豁免剩余验收并关闭；不再追验，后续遇到问题再处理 | `docs/implementation-records/2026-12-04-persistent-backgrounds.md` |
| [DEV-32](tickets/dev-32.md) | in_progress | Windows x64 候选构建、随包运行时/许可和按用户程序管理已有本地成果 | 随包Node权限、真实安装/升级/卸载/干净机、显式数据清理及发布仍未验收 | `experiments/dev-32/README.md` |

## 验收边界

用户选择跳过的干净Windows机器验证仍记为not_run；真实provider接收/审批/续接、人工SaveFileDialog操作、物理WAL备份和分发升级不由本地模拟或结构检查替代。各票保留其原始强制验收项，待输入、观察、结果及证据接收后才关闭。

用户于2026-12-06明确将真实provider联合验收、安装与干净机验证移交手动复核。Agent继续代码修复、受控验证及必要交付材料；相关结果保持not_run/user_manual_review，不能写为通过。完整边界见仓库根`docs/2026-12-06-manual-verification-handoff.md`。

2026-12-06本地可靠性阶段已接收：旧版加密备份先验证原版本再隔离迁移、草稿失败及并发新输入的保存屏障、干净源码构建顺序。无dist源码完整check345 API/133 web/18 desktop通过，保留4项次要问题。升级恢复点显式归档/私有点取回已另阶段接收；真实provider及安装/干净机不由此通过。归档位于仓库根`docs/implementation-records/2026-12-06-review-reliability-fixes.md`。


2026-12-07升级恢复点管理本地接收：显式归档保留、原密钥取回独立停用副本和明确打开/重试入口，经一次独立审查及一轮4项实质修复接收。源码d1679b5完整370 API/133 web/31 desktop及类型/构建/文档、10Python审计通过，保留3项次要问题。实际原生交互及用户手动分组仍not_run。独立试用快照已在自有临时数据上通过真实页面和重启持久化5项检查，供用户尽快开始迭代，详见仓库根docs/2026-12-07-preview-baseline.md；不代表安装版或整票完成。


2026-12-07用户已更新授权，由Agent接手真实provider与安装。专用设备授权后的真实发送、原thread续接、busy steer/错turn拒绝、原生审批/问答、防重复、单写者及真实丢回执后重开对账已取得证据；真实候选隔离安装、升级/回退、卸载保数据/配置、重装和专用数据清理已通过。具体范围和未执行项见仓库根docs/implementation-records/2026-12-07-independent-follow-through.md。历史manual-only记录保留为历史，不能据此停止当前授权工作。整票状态仍按逐项AT证据收口。

## 2026-12-07 逐AT验收索引与最终候选

32张票的167个票据AT关联项已建立机器可读索引，见仓库根`docs/implementation-records/2026-12-07-acceptance-ledger.json`及同名Markdown。索引区分完整AT接收、历史局部证据和本次实际执行子场景；没有以测试套件通过批量关闭软件票。

最终本机完整检查375 API/138 Web/33 Desktop与类型/构建/138操作契约通过。最终候选安装后的随包Node浏览器6项与真实文件安装生命周期8项通过，后者记录精确清单hash及第一张任务ID。源码快照373文件与分发清单3066文件校验通过；候选仍未签名、未提交、未发布。精确身份见`experiments/dev-32/evidence/final-package-2026-12-07.json`。独立Windows评估VM尚在准备，不能提前算通过。

最新39d1d685候选在参考VM项目首屏1412ms/第二窗口1354ms，总读p9556ms/写26ms；冷启动12262ms与首次中文检索2188ms仍单独失败，继续诊断。新增只读结构索引无迁移，最终审查翻页竞争已取得实际浏览器RED/GREEN。详细子场景及精确包身份见根验收台账与性能记录。

后续有界映射候选实际VM项目/第二窗口1435/1327ms，首次中文检索487ms，总读p9538ms/写25ms，真实host8生命周期通过；完整原生冷启动10863ms仍留差距。指南修正候选只修正指南与源码副本，3079安装文件及6实际浏览器通过；可执行/安装器/依赖字节同一性已核对。最后ZIP再跑VM保持not_run；用户已选择本机未签名试用，VM助手已停止，当前无需UAC。公开发布暂缓。

## 独立收口续作

新增8张票逐项接收：DEV02/03/05/06/08/09/10/11。原子子树移动晚期故障回滚、精确3/6有效叶子、新增/恢复导致祖先收口失效、旧context完成拒绝及三个session同时工作均有明确实际断言；DEV08/09真实浏览器独立重跑6/10项通过。接收单见上表。当前已安装的本机试用仍为4dbd65f6旧候选，新代码未覆盖用户版本。冷启动新改动与剩余性能差距另记，不将主机样本当参考VM已通过。

基础职责另接收DEV01/22；当前15done/17in_progress。DEV01新进程实际浏览器19项、DEV15/16独立回归各9项通过；后两者的Windows原生文件对话框仍未接收，不因复核通过提前关闭。原生目录选择器进程可在桌面会话启动，但支持的自动化接口未返回可操作窗口；对照可见启动参数仍未得到可操作窗口，不能据此认定产品缺陷，专用任务已停止。
