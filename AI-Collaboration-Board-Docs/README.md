# AI 协作任务平台开发资料包

版本：0.13 多 session 协作与嵌套卡片产品设计稿。日期：2026-11-30，Europe/London。项目暂称「协作任务台」，名称不构成品牌决定。本包用于新项目立项、评审和开发，不包含已实现的软件，不属于 RP4 的功能变更。

## 产品一句话

一个由用户在外部对话中指导、供多个 AI session 共享上下文并协作推进项目的工作台。AI 经授权 API 同步 Spec、建卡/拆票、认领并记录成果；卡可打开自己的子看板并继续建子卡，各层提供 To do / In progress / Done / Retro 四栏。MVP 包含手动 retrospective 与轻量知识审批，允许零产出。提供 MIT 开源、免费托管及自行部署方向；平台不调用模型、不自动调度或执行。

## 已确认与设计建议

用户已确认：对外提供托管网站、直接自助注册，每位用户管理自己的私有个人空间；第一阶段无团队成员和复杂角色，官方初期免费为主；选择MIT、公开GitHub并支持自行部署，盈利非当前主要目标；多个 AI 通过 API 更新；用户开启并指导 AI session，AI 自己同步 Spec/建卡/拆分和认领；项目可分模块和多个子项目；子项目有 Spec 和 tickets；AI 做完按验收要求更新状态；可在网站查看进展；不同电脑/文件夹可以参与，须有版本与交接规则。

当前产品体验原件为[第15章 MVP PRD](docs/15-collaboration-mvp.md)，发布路径见[第14章第8节](docs/14-hosted-product.md#8-mvp与后续迭代)；[开源MVP决策](docs/adr/0004-open-source-mvp.md)记录取舍。版权署名、正式GitHub地址和实际开源发布尚待落实，本包不声称已经公开代码。

本轮另已确认：必要要求直接提供，其余资料按需读取；按内容保持权威原件；知识提案经 owner 分类审批；手动复盘只提交有用改进，允许零产出及修订/合并/废止旧知识。详见[共享知识与手动复盘](docs/13-knowledge-retrospective.md)。

**覆盖边界：** 现有50项API和DEV-01至DEV-18覆盖0.9任务执行基线。0.10新增产品行为尚未契约化，由[DEV-19](docs/tickets/dev-19.md)补齐领域/API/权限/恢复与后续实现票；0.11公开注册与空间隔离另由[DEV-20](docs/tickets/dev-20.md)先契约化。不得据旧接口声称新增范围可直接完整实施或直接上线多用户服务。

本包的产品默认值：每空间一个 owner；六种内部执行状态映射到四栏看板，Retro 独立记录复盘位置；卡可递归包含子卡，聚合父卡不直接执行，按叶子票汇总并显式验收收口；每叶子票仅一个活跃 session/execution。AI 在用户指导下经授权维护 Spec/票并认领，不再要求用户先网页建卡或人工指派。默认 Done 表示本票工作完成，合并和部署另列；TypeScript 模块化单体与 PostgreSQL 为技术建议。除上述用户已确认项，其余可在开工评审时修改，但须同步相关契约。

## 阅读顺序

先读[第15章](docs/15-collaboration-mvp.md)，确认当前定位、卡内建卡、四栏/Retro、父卡规则与产品默认值。下述工程资料中标为旧基线的 API/状态图与开发票仍须契约化，不可直接实施。

1. [产品边界与决策](docs/00-product-brief.md)：先确认做什么、不做什么。
2. [产品需求](docs/01-prd.md)：角色、功能、业务规则及需求 ID。
3. [页面与交互](docs/02-ux.md)：页面、看板、详情、空状态和失败状态。
4. [领域与数据](docs/03-domain-data.md)：状态机、约束、版本和聚合。
5. [AI 协作协议](docs/04-ai-protocol.md)：跨文件夹、指令、交接与冲突。
6. [API 契约](docs/05-api-contract.md)及[机器接口草案](contracts/openapi.json)。
7. [技术架构](docs/06-architecture.md)、[安全与运维](docs/07-security-ops.md)。
8. [验收与追踪](docs/08-acceptance.md)、[实施分期](docs/09-roadmap.md)。
9. [共享知识与手动复盘](docs/13-knowledge-retrospective.md)、[术语](GLOSSARY.md)与[知识权威决策](docs/adr/0001-knowledge-authority.md)、[复盘决策](docs/adr/0002-manual-retrospective.md)。
10. [开源与公开个人服务](docs/14-hosted-product.md)与[托管方向决策](docs/adr/0003-hosted-personal-service.md)：公开注册、个人空间、免费起步及待定契约。
11. [风险与待确认决策](docs/10-risks-decisions.md)、[新项目启动说明](docs/11-bootstrap-prompt.md)。

附：[示例 RP4/OBD 层级](examples/rp4-obd.md)、[Spec 模板](templates/SPEC.md)、[Ticket 模板](templates/TICKET.md)、[项目 instruction 接入模板](templates/AGENTS.integration.md)、[参考来源](docs/12-references.md)。

## 怎么交给下一个 AI

将整个资料包复制到新项目，以本 README 为入口。先让 AI 阅读 15、00、03、04、05、13、14 和 11，报告关键约束，再只执行获授权的实施票。不要一次把全部文档重复注入每个任务。遇到矛盾时，以用户最新明确决定为先，其次是修订后的产品需求及领域/API 契约；示例不能改变规范。

这是开发前规格，验收表描述将来必须通过的测试，并不表示测试已执行。资料包交付时仅验证文档结构、链接、JSON、基线路由对应和追踪关系；新增范围的契约缺口单独列明。

## 修改纪律

需求 ID 一经分配保持稳定。更改业务规则时同步领域规则、API、验收和任务依赖；修订记录写入版本记录。FULL-SPEC.md 是按索引拼接的阅读副本，分文件为原件；重打包必须重新生成，不能双向编辑。

## 分发与自检

[完整连续阅读版](FULL-SPEC.md)便于整体审阅；[质量与边界报告](QUALITY-REPORT.md)记录资料包检查范围。机器契约使用边界见[契约说明](contracts/README.md)。在资料包根目录运行 `python tools/build_docs.py` 重建连续阅读副本与清单，再运行 `python tools/validate_docs.py` 进行离线结构检查；`python tools/build_docs.py --check` 检查生成物是否与原件一致。
