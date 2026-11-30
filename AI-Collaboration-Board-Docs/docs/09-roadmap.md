# 分期实施与开发票索引

DEV-01至DEV-18覆盖0.9任务执行基线；0.13由DEV-19契约化轻量知识和手动复盘，DEV-20协调AI规划/session/认领与嵌套卡的严格契约；实施票待补。0.11公开注册、个人空间隔离由DEV-20先契约化；DEV-01在DEV-20完成且修订后才可实施。既有M0至M3仅为旧基线路径，不是当前公开产品的完整排期。

本章是待新项目评审的工作分解，不授权立即实施，不声称已建代码仓库。各票初始状态draft，用户在新项目确认设计和技术栈后再标ready-for-agent。可先完成第一个闭环，但不能跳过安全的版本和执行归属约束。

## 1. 里程碑

旧基线M0：人能登录、建项目树、写Spec和票。M1：人手动指派、AI通过API读取context并更新完成，包含版本/并发保护。M2：完善看板、搜索、交接、证据与确认。M3：备份、恢复、安全/并发验收与私有部署。

M0可内部演示；M1可用测试仓库试跑；旧M3通过不代表公开产品可用；当前还须通过DEV-19/20派生的知识、注册、隔离与运营验收。自动AI调度、模型调用、Git自动合并、自动部署和团队成员均为后续独立立项，不顺手加入第一期。

## 2. 开发票

| 票 | 独立交付 | 依赖 | 主要验收 |
|---|---|---|---|
| [DEV-01](tickets/dev-01.md) | 应用骨架、空间owner登录及项目入口（待修订） | DEV-20 | AT-001,AT-002 |
| [DEV-02](tickets/dev-02.md) | 项目树、移动、归档和聚合 | DEV-01 | AT-003,AT-004,AT-005 |
| [DEV-03](tickets/dev-03.md) | Ticket定义、编号、准备、依赖与版本 | DEV-02 | AT-007,AT-008,AT-009,AT-026 |
| [DEV-04](tickets/dev-04.md) | Spec草稿和不可变发布修订 | DEV-03 | AT-005,AT-006 |
| [DEV-05](tickets/dev-05.md) | 项目instruction发布与hash | DEV-04 | AT-021 |
| [DEV-06](tickets/dev-06.md) | Agent身份、受限token与人工指派 | DEV-03 | AT-001,AT-010,AT-030 |
| [DEV-07](tickets/dev-07.md) | 精简context、快照与版本失效 | DEV-05,DEV-06 | AT-011,AT-021,AT-024 |
| [DEV-08](tickets/dev-08.md) | 事务start和工作位置互斥 | DEV-07 | AT-013,AT-022,AT-023 |
| [DEV-09](tickets/dev-09.md) | progress、阻塞、ack、停止与接手 | DEV-08 | AT-014,AT-015,AT-016 |
| [DEV-10](tickets/dev-10.md) | 完成证据、原子Done与重开 | DEV-09 | AT-012,AT-017,AT-018 |
| [DEV-11](tickets/dev-11.md) | 人工验收/合并/部署确认维度 | DEV-10 | AT-019,AT-020 |
| [DEV-12](tickets/dev-12.md) | 看板、列表、详情及冲突交互 | DEV-10 | AT-026,AT-027,AT-028 |
| [DEV-13](tickets/dev-13.md) | Spec/instruction界面与复制给AI | DEV-07,DEV-12 | AT-006,AT-021,AT-025 |
| [DEV-14](tickets/dev-14.md) | 搜索、活动cursor与进展展示 | DEV-12 | AT-014,AT-029,AT-031,AT-035 |
| [DEV-15](tickets/dev-15.md) | 导出、预检和空空间逻辑恢复 | DEV-11,DEV-14 | AT-032 |
| [DEV-16](tickets/dev-16.md) | 部署配置、备份、数据库恢复与升级 | DEV-15 | AT-033 |
| [DEV-17](tickets/dev-17.md) | 并发、安全及两目录端到端验收 | DEV-13,DEV-14,DEV-16 | AT-001至AT-035 |
| [DEV-18](tickets/dev-18.md) | 用户试跑、操作文档与发布交接 | DEV-17 | 上线验收走查8步 |
| [DEV-19](tickets/dev-19.md) | 轻量知识、手动复盘与协作来源契约（general，不实施软件） | 无，可在基础开发前进行 | MVP FR-070至FR-077及FR-096,FR-101,FR-102；AT-036至AT-043,AT-060,AT-065,AT-066 |
| [DEV-20](tickets/dev-20.md) | 公开个人服务的身份与隔离契约设计（general） | 无，与DEV-19协调 | FR-080至FR-091及AT-044至AT-055设计走查 |

## 3. 每票执行格式

每票采用templates/TICKET.md，必须包含：目标、范围、不做什么、前置票、受影响模块、输入/输出接口、实现步骤、验收ID、证据、回退边界和交接。先针对真实失败模式写测试，再实现最小行为，运行对应测试并记录结果。配置和脚手架随产生用户价值的票交付，不另造几十张空票。

建议新项目测试入口约定为pnpm test:unit、pnpm test:integration、pnpm test:contract和pnpm test:e2e；它们是要在DEV-01建立的命令契约，不是本包已经存在可运行的脚本。具体测试文件按feature放置，禁止凭不存在的文件路径声称已通过。

## 4. 接口与文件责任

DEV-01创建apps/web、apps/api、packages/contracts和数据库迁移入口，给出本地启动/重置测试库命令。DEV-02实现projects/nodes领域和路由。DEV-03建立tickets/依赖、row_version/task_version、幂等runner与事件同事务基础。DEV-04/05实现发布修订与hash。DEV-06实现agent grant与指派权限。DEV-07输出ContextService.build/verifyCurrent，供DEV-08/09/10调用。

DEV-08输出ExecutionService.start和workspace_claim生命周期。DEV-09补ExecutionService.ack/block/resume/handoff/stop。DEV-10输出complete及completion保存。DEV-11只追加确认，不绕过complete门槛。DEV-12消费这些API，不新建另一套前端状态机。DEV-14活动流复用所有业务事务的events。DEV-15/16的恢复必须调用统一停用策略。

公共模块（contracts、数据库迁移、幂等runner、事件签名）由当前基础票负责。并行改动这些模块前先人工协调；不同页面可在契约稳定后并行，不因为文件夹不同就默认没有冲突。

## 5. 第一条可演示路径

优先用general票跑通：owner最小身份/授权→外部对话约定→AI发布Spec/建父卡及叶子子卡→读取祖先context→明确认领→progress→证据完成→网页看到子卡Done及父进度→显式父卡收口。再用code票加入仓库/commit与依赖交接。这个演示仍须权限、ETag、epoch、幂等和原子完成，不能以「原型」为由绕开后续会依赖的核心规则。

## 6. 估算方式

不以固定token数或未经验证的「一天完成」承诺排期。DEV-01至DEV-03做出可运行切片后，记录实际开发、回归和返工时间，再更新后续估算。区分实现、验证、部署与运维成本。若资源有限，可延后美化、主题和高级筛选；不能删掉版本保护、权限与恢复。

## 7. 版本交付

每票提交可定位commit和验收证据。合并前对最新集成分支运行相关集成检查；发布以集成分支明确commit为来源。研发平台本身的第一次开发使用本资料包+人工Git流程，不依赖尚未建成的平台来引导自己的权限和状态。上线稳定后才把自己的开发票迁入。

## 8. 全量开发票

原18张实施票及新增DEV-19/20设计票均已展开为独立文件，表中票号可直接打开。机器索引见[implementation-tickets.json](../contracts/implementation-tickets.json)。这些是开发任务草案，不是当前已执行的tickets。

## 9. 公开版实施入口

先完成DEV-20的身份/隔离设计，并与DEV-19的知识模型对齐，再修订原实施票和增加缺失实现票。直接自助注册、每人私有空间和免费起步已确认；团队、完整订阅支付及自主编排不进入当前实施票。旧18票不能未经重排便视为公开版完整交付计划。

## 10. 0.12 当前MVP

当前范围原件见[第14章第8节](14-hosted-product.md#8-mvp与后续迭代)：基础协作、公开个人服务、轻量知识审批、MIT及自行部署。0.13当前体验以[第15章](15-collaboration-mvp.md)为准，DEV-19补轻量知识与手动复盘，DEV-20补AI规划/session/认领、嵌套卡及公开注册/隔离和双部署交付，原实施票按此重排。

权限、版本保护、必要证据及运行恢复仍保留。复杂导入、自动知识匹配及高级界面等为后续候选，最终拆票时明确，不在本轮擅删FR。原18票与M0至M3是历史参考，不作为首版全量清单。

## 11. 0.13 内部试用优先

当前里程碑以第15章M0至M4为准。第一可用切片覆盖AI写入、子卡认领和成果；日常试用门槛还包含父卡聚合/收口、3–5 session协作、手动Retro与轻量知识、必要导出和恢复。公开运营准备单独设置退出条件，不以它们拖延内部试用；权限、版本与数据安全不可延期。

旧DEV-01至DEV-18仍为历史实施草案，不代表0.13完整可执行拆票；DEV-19/20输出严格接口、FR/AT责任和新实施票后，才可进入开发。
