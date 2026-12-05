# AI Collaboration Board 开发规格包

版本：0.14；日期：2026-12-01，Europe/London。本包是正式开发输入，不是已实现的软件或发布证明。历史规则的修订见 [版本记录](VERSION-HISTORY.md)。

实际开发状态与剩余范围见[当前实施进度](docs/15-implementation-progress.md)，该进度记录与需求基线及软件验收分别维护。

## 当前产品基线

用户下载安装到本机，双击启动本地服务与工作台，无需部署托管服务或注册云账户。用户先创建 Project 卡片，再进入 To do / In progress / Done 三栏看板；卡片可递归包含子看板。AI 经授权 API 维护 Spec、任务、成果与问题。用户可在工作台内打开绑定 Codex 对话，处理决定后显式交回**原 session**继续；保持负责人和任务进度，送达不等于任务完成。产品不自主调度 session 或连续跑票。

Instructions 是项目协作要求的权威原件，owner 发布版本；Specs 保存范围与验收；References 保存外部文档、模型、图片、书籍等材料的来源和使用条件。每个项目维护 Skills / MCP 的固定版本清单，session 核对当前要求与自身环境。复盘附着在任务或看板，根层文档索引指向同一记录，不设 Retro 栏；结果允许为零，有用结果落实到相应原件。

中文／英文 UI、输入保留、可访问性和摄影背景均为交付范围。界面采用用户确认的等宽字体与照片适配卡片系统，不通过原型视觉声称接入已完成。本地运行不等于模型离线：Codex 等外部服务仍可能联网。

## 阅读顺序与权威

1. [当前 MVP](docs/15-collaboration-mvp.md)与[产品边界](docs/00-product-brief.md)：已确认行为、非目标和交付形态。
2. [稳定需求 ID](docs/01-prd.md)与[验收矩阵](docs/08-acceptance.md)：以本版 FR / AT 为实施追踪输入；旧草案的公开注册、四栏及双部署要求已修订，不能从历史版本重新引入。
3. [领域模型](docs/03-domain-data.md)、[AI 协议](docs/04-ai-protocol.md)、[API 文本](docs/05-api-contract.md)与[OpenAPI](contracts/openapi.json)：字段、状态、权限、并发与错误约束。
4. [UX](docs/02-ux.md)、[复盘与原件落实](docs/13-knowledge-retrospective.md)、[术语](GLOSSARY.md)。
5. [架构](docs/06-architecture.md)、[本地安全与恢复](docs/07-security-ops.md)、[路线图](docs/09-roadmap.md)、[风险与技术门槛](docs/10-risks-decisions.md)。
6. [Tickets 机器清单](contracts/implementation-tickets.json)和[开发票](docs/tickets/dev-01.md)：按依赖和 ready 定义推进，不按编号盲目顺序实施。
7. [新项目启动说明](docs/11-bootstrap-prompt.md)、[模板](templates/TICKET.md)、[示例](examples/rp4-obd.md)、[契约使用说明](contracts/README.md)。

ADR-0006/0007 记录来源范围复盘与项目指令权威；[ADR-0008](docs/adr/0008-local-app-and-session-continuation.md)记录本地安装、内嵌 Codex 和原 session 继续。第14章及较早 ADR 中的托管发布路径仅为历史，不能成为本地 MVP 的开发前置。

遇到冲突，以用户最新明确决定为先，再按当前版本的需求、领域/API 和验收共同核对；示例不改变规范。根工作区的 PRODUCT.md / DESIGN.md 及 UX 讨论属于本包的上游上下文；本包内部相对链接保持可独立分发。

## 开工与证据

已有仓库交付工程基础与内存交互原型，业务持久化、安装包和真实 Codex 对话尚未实现。现有 PostgreSQL 健康检查只证明此前基础可连接，不决定本地应用必须安装外部数据库。

DEV-19/20 的契约对齐责任已明确拆分到新版文档及后续实施票，不能继续用“以后补契约”掩盖实现范围。安装器和 Codex 适配器的技术验证须先产出版本、环境、恢复及错误路径证据，才能解锁相应功能；未验证的外部桌面聊天不能宣称可控制。

FR / AT 描述目标行为；ready 只表示可开始对应工作，done 必须有实际完成证据。文档校验通过不等于业务、浏览器、安全、安装、性能或恢复验收通过。正式范围与当前遗留风险见 [质量报告](QUALITY-REPORT.md)。

## 修改与自检

需求 ID 保留以追踪本版草案修订；改规则须同步领域、API、示例、验收、开发票与机器清单。本版对旧公开服务需求的语义修订在版本记录列明，不宣称旧版测试可沿用。

FULL-SPEC.md 是生成的连续阅读副本；分文件才是原件。不要双向编辑。在本包根目录执行：

```text
python tools/build_docs.py
python tools/validate_docs.py
python tools/build_docs.py --check
```

构建同时更新含字节数和 SHA-256 的 package-manifest.json。校验覆盖文档链接、需求／验收追踪、开发票双向覆盖与依赖无环、机器清单与票正文元数据、API 路由对应、JSON 引用、示例哈希以及生成物一致性。
