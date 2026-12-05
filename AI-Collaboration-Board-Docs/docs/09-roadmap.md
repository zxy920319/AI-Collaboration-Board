# 分期实施与开发票索引

基线：0.14 DRAFT，2026-12-01。原 DEV-01至DEV-18是任务执行基础，DEV-19/20先使关联复盘/指令/References/项目工具、嵌套协作、本地安装与Codex续接的严格契约一致；各票状态以机器索引与独立票为准；契约/接入实验可在其依赖满足时先行，不因原型存在而视为运行测试通过。完整票索引以同轮修订的机器索引及独立票为准；下表保留基础票导航，不替代新增票责任。

当前实施状态与证据见[实施进度](15-implementation-progress.md)；机器索引与独立票状态已按2026-12-05同步，不能将规格初始状态当作代码进度。

## 1. 里程碑

| 门槛 | 退出条件 |
|---|---|
| M0 正式开发前 | 0.14文档/稳定FR-AT/严格schema/API/票映射一致；SQLite本地存储、包装与支持系统选择留记录；原有版本/授权/并发保护保持 |
| M1 本地可用切片 | 干净机器双击安装启动，本地owner与项目卡首页、三栏、Spec/Instructions、叶子认领/进展/证据完成及持久存储可用 |
| M2 原会话继续 | Codex嵌入thread绑定、问题/审批、保存并交回同session，busy/单写者/失败队列/断线对账有真实集成证据 |
| M3 日常协作 | 3–5session、递归子板/父收口、后代关注、复盘零产出/原件落实、工具版本就绪、zh/en/手机/照片可读性及恢复验收 |
| M4 本地公开交付 | 安装/更新/卸载、回环安全、凭据、备份恢复与所声明adapter版本实测；MIT/真实GitHub/安装包与操作文档齐全 |

不以公开注册、服务器部署或支付作为前置。自动找票/唤醒、团队、自动Git合并与部署不加入首版。用户显式发送start/steer属于M2既定范围。

## 2. 开发票

下表由本轮最终机器索引逐项同步；依赖以票据 JSON 为准，ready 仅表示可开始，不表示完成。

| 票 | 独立交付 | 依赖 | 主要验收 |
|---|---|---|---|
| [DEV-01](tickets/dev-01.md) | 本地工作空间与 Projects 首页 | DEV-22 | AT-001,AT-002,AT-044,AT-045,AT-049,AT-050,AT-068 |
| [DEV-02](tickets/dev-02.md) | 分类树、嵌套卡结构与归档 | DEV-01 | AT-003,AT-004,AT-005,AT-056,AT-061 |
| [DEV-03](tickets/dev-03.md) | 任务定义、准备条件、依赖与规划写入 | DEV-02 | AT-007,AT-008,AT-009,AT-010,AT-011,AT-012,AT-062 |
| [DEV-04](tickets/dev-04.md) | Spec 修订、导入归档与引用 | DEV-03 | AT-005,AT-006,AT-074 |
| [DEV-05](tickets/dev-05.md) | 权威 Instructions 发布与版本核对 | DEV-04 | AT-021,AT-074 |
| [DEV-06](tickets/dev-06.md) | 本地 agent 凭据、项目 grant 与 session 身份 | DEV-22,DEV-03 | AT-001,AT-010,AT-030,AT-046,AT-047,AT-062,AT-063 |
| [DEV-07](tickets/dev-07.md) | 祖先上下文、版本快照和按需读取 | DEV-05,DEV-06 | AT-011,AT-021,AT-024,AT-036,AT-037,AT-038,AT-064 |
| [DEV-08](tickets/dev-08.md) | 原子认领、目录互斥与活跃票拆分 | DEV-07,DEV-26 | AT-013,AT-022,AT-023,AT-058,AT-063,AT-073 |
| [DEV-09](tickets/dev-09.md) | 进展、阻塞、停止及换负责人交接 | DEV-08 | AT-014,AT-015,AT-016,AT-065 |
| [DEV-10](tickets/dev-10.md) | 成果完成、父卡显式收口与重开 | DEV-09 | AT-012,AT-017,AT-018,AT-059,AT-061 |
| [DEV-11](tickets/dev-11.md) | 人工验收、合并和发布来源确认 | DEV-10 | AT-019,AT-020 |
| [DEV-12](tickets/dev-12.md) | 三栏嵌套看板、详情和冲突交互 | DEV-10 | AT-026,AT-027,AT-028,AT-055,AT-057 |
| [DEV-13](tickets/dev-13.md) | Instructions 与 Spec 页面及 AI 接入说明 | DEV-07,DEV-12 | AT-006,AT-021,AT-025 |
| [DEV-14](tickets/dev-14.md) | 搜索、活动游标与可信运行观察 | DEV-12 | AT-014,AT-029,AT-031,AT-035 |
| [DEV-15](tickets/dev-15.md) | 完整逻辑导出、预检和隔离恢复 | DEV-11,DEV-14,DEV-25,DEV-26,DEV-27,DEV-30,DEV-31 | AT-032,AT-048,AT-067,AT-078 |
| [DEV-16](tickets/dev-16.md) | SQLite 一致性备份、恢复与升级回滚 | DEV-15,DEV-21 | AT-033,AT-054,AT-069,AT-078 |
| [DEV-17](tickets/dev-17.md) | 本地安全、并发与端到端验收 | DEV-13,DEV-14,DEV-16,DEV-24,DEV-25,DEV-26,DEV-27,DEV-28,DEV-29,DEV-30,DEV-31,DEV-19,DEV-20 | AT-001,AT-008,AT-013,AT-016,AT-017,AT-021,AT-022,AT-023,AT-028,AT-030,AT-032,AT-033,AT-034,AT-035,AT-046,AT-051,AT-079,AT-080 |
| [DEV-18](tickets/dev-18.md) | 安装用户试跑、文档与本地发布交接 | DEV-17,DEV-32 | AT-025,AT-027,AT-032,AT-033,AT-049,AT-051,AT-052,AT-053,AT-054,AT-055,AT-069,AT-080 |
| [DEV-19](tickets/dev-19.md) | 复盘、经验与权威原件契约核对 | 无 | AT-036,AT-037,AT-038,AT-039,AT-040,AT-041,AT-042,AT-043,AT-060,AT-065,AT-066 |
| [DEV-20](tickets/dev-20.md) | 本地产品与领域接口基线核对 | 无 | AT-044,AT-045,AT-046,AT-047,AT-048,AT-049,AT-050,AT-051,AT-054,AT-055,AT-062,AT-063,AT-064,AT-067,AT-080 |
| [DEV-21](tickets/dev-21.md) | 双击安装与桌面外壳有界技术实验 | 无 | AT-054,AT-069,AT-080 |
| [DEV-22](tickets/dev-22.md) | 本地服务安全启动与 SQLite 基础迁移 | DEV-21 | AT-044,AT-045,AT-046,AT-051,AT-079 |
| [DEV-23](tickets/dev-23.md) | Codex App Server 兼容性与单写者实验 | 无 | AT-070,AT-072,AT-080 |
| [DEV-24](tickets/dev-24.md) | 内嵌 Codex 对话、审批与运行事件 | DEV-23,DEV-06,DEV-12 | AT-070,AT-072 |
| [DEV-25](tickets/dev-25.md) | 同 owner 决定保存、可靠交回与对账重试 | DEV-24,DEV-09,DEV-07 | AT-071 |
| [DEV-26](tickets/dev-26.md) | 项目 Skills/MCP 清单与环境就绪核对 | DEV-07,DEV-23 | AT-073 |
| [DEV-27](tickets/dev-27.md) | 参考资料与本地附件来源管理 | DEV-04,DEV-06 | AT-074 |
| [DEV-28](tickets/dev-28.md) | 中英界面与无障碍核心流程 | DEV-12,DEV-24,DEV-26,DEV-27,DEV-30,DEV-31 | AT-075,AT-076 |
| [DEV-29](tickets/dev-29.md) | 跨层需关注筛选与手机直接处理 | DEV-12,DEV-14,DEV-25 | AT-077 |
| [DEV-30](tickets/dev-30.md) | 关联任务与看板的复盘和经验落实 | DEV-13 | AT-036,AT-037,AT-038,AT-039,AT-040,AT-041,AT-042,AT-043,AT-060,AT-065,AT-066 |
| [DEV-31](tickets/dev-31.md) | 摄影背景、遮罩与稳定工作台视觉 | DEV-12,DEV-22 | AT-076 |
| [DEV-32](tickets/dev-32.md) | 可分发安装包、许可证与升级发布验证 | DEV-21,DEV-17 | AT-052,AT-053,AT-054,AT-069,AT-080 |

## 3. 每票与执行证据

采用 templates/TICKET.md：目标、范围、非目标、依赖、接口输入输出、实施步骤、FR/AT、证据、回退和交接。设计票验证契约完整性；实现票交付可定位commit及真实命令/环境/结果，不能拿文档审阅代替运行通过。所有有效FR与AT须有实际票责任，不靠范围段落的泛引用冒充覆盖。

事务/授权/ETag/epoch/context/幂等和证据应随第一切片交付。真实数据库并发、HTTP契约、浏览器、adapter集成及隔离恢复各验证自身边界。备份和迁移使用统一停用active策略，不自动重发已保存决定。

## 4. 第一条演示与接口责任

用general票：双击启动 → Project卡 → 三栏父子票 → 最新context → 认领 → Codex提问 → 保存决定并送回原thread → 可信事件 → 证据完成 → 显式父收口。再加code仓库/commit与不同目录依赖交接。展示未送达、只链接能力和审批中断，不以模拟成功代替真实adapter。

前端消费统一领域API，不另建状态机。公共contracts、数据库迁移、幂等runner、事件与context签名先固定依赖；共享模块变更先协调。备份/导入校验父子/session/决定/复盘关系并排除秘密。原有接口路径和运行实现若未满足新契约须明确标缺口。

## 5. 排期与交付

按退出条件估算，记录可运行切片耗时后更新后续；不承诺固定token或未验证工期。程序与数据分离、迁移备份、退出重开、未送达队列和单写者属于可靠性，不当美化延期。合并前按最新集成commit验证，发布以可定位构建及实测安装包为依据。本平台首次开发仍用人工Git和资料包，不依赖未建成平台管理自己。

0.14修订旧草稿FR/AT含义并重排票，不继承0.9测试通过状态。AT-080验证契约/开发/发布门槛及证据分层，不声称本轮全部功能实现。严格API与实施票的具体完成状况以实际检查为准。
