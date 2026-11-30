# AI 协作工作台

## Platform

web

## Stack

当前交付为静态 HTML / CSS / JavaScript 交互原型，从已审阅的 low-fi v0.3 演进。无需依赖安装或构建；真实服务的既定 TypeScript / PostgreSQL 基线与 API 契约不由原型替代。

## Users

同时指导多个外部 AI session 的个人用户。首批场景是个人开发者，参考资源也可涉及模型、图片、书籍等工作材料；首版只有一位人类 owner，支持中文与英文 UI。

## Product Purpose

让多个 AI 共享当前要求、任务归属、决定、成果和经验；让用户发现需要介入的问题，并接续已有工作。人使用网页，获授权 AI 使用结构化读取与写入接口。

## Operating Context

先创建 Project 卡片，再进入项目的 To do / In progress / Done 看板。卡片可包含子看板；父卡聚合叶子工作，需要单独验收收口。AI 运行情况与任务进度分别显示，停止或结束一轮不等于任务完成。

## Authoritative Project Context

- Instructions 是平台维护的当前项目指令原件；owner 发布，各 session 核对版本。
- Spec 组织当前目标、范围、交付与验收，可归档外部 to-spec 生成文档。
- 决定留在相关原件／任务的变更记录，不设另一个竞争的要求正文。
- References 是参考资料入口，保存来源与读取条件。
- 每个项目拥有自己的 Skill / MCP 清单，要求版本与实际就绪情况分别记录；工具认证不通过共享正文传递。
- 复盘围绕任务或看板，根层文档索引关联原工作详情；默认可读本项目历史，跨项目需要明确授权。复盘结果落实到对应原件，不自动成为指令。

## Constraints

平台不调度、唤醒或调用模型。原型中同步、认证、运行事件、完成与发布只改变内存；没有真实 API、账户、凭据、安装或文件托管。刷新会重置数据。对外部 session 的即时状态、安装能力及是否已读取，不能以页面上的模拟动作宣称真实接通。

## Evidence on Hand

产品原稿为 `AI-Collaboration-Board-Docs/docs/15-collaboration-mvp.md`；后续用户决定记录于 `docs/superpowers/specs/2026-11-30-collaboration-workspace-ux-design.md`、ADR-0006/0007 及本轮高保真交付文档。旧原稿中四栏、知识栏等表述已被后续讨论修订。

## Product Principles

1. 当前要求只有明确的权威来源，历史材料保留出处。
2. 进度、归属、运行观察与等待原因分别表达。
3. 围绕项目和任务组织协作，减少用户重复转述。
4. 完成以成果和验收为依据，复盘允许零产出。
5. 界面语言切换不覆盖用户文档的原始语言。
