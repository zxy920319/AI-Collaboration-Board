# 技术架构与代码边界

## 1. 选型提案

建议使用 TypeScript 全栈、React 前端、Fastify API、PostgreSQL 持久化，普通 HTTP 加轮询。部署为一个Web/API应用与一个数据库的模块化单体。第一期不依赖Redis、消息队列、向量数据库、模型API、GitHub App或AI运行器。

以上是本稿设计建议，不是用户指定栈。开工时选择仍受支持的运行时和依赖版本并锁定lockfile/镜像digest；本包不随意声称某个版本是最新。正式接口的JSON Schema由服务端代码定义并导出OpenAPI，避免手写规范与实现各自漂移。Fastify对schema的编译能力只用于开发者维护的schema，不能执行用户提交的schema。

```mermaid
flowchart LR
    H[用户浏览器] -->|session + CSRF| API[Web/API模块化单体]
    A[用户手动指挥的外部AI] -->|受限token + 明确ticket| API
    API --> D[(PostgreSQL)]
    H --> G[独立代码仓库/项目环境]
    A --> G
    API -.仅保存引用，不执行.-> G
```

浏览器与API同源，简化认证和部署；静态资源由同一服务或反向代理提供。正式交付面向公网HTTPS网站及自助注册；每个个人空间数据私有。主机、域名及注册/隔离实现待DEV-20确定。

## 2. 建议目录

```text
apps/web/src/
  features/projects/     项目树与聚合
  features/tickets/      看板、列表、详情、状态表单
  features/specs/        修订编辑与差异
  features/instructions/ 项目指令版本与接入
  features/settings/     agent、令牌、导出
  shared/api/            HTTP客户端、ETag、幂等与错误映射
apps/api/src/
  modules/auth/          session、CSRF、agent token
  modules/projects/     项目、仓库登记、节点移动
  modules/specs/         Spec与revision
  modules/instructions/  统一instruction与revision
  modules/tickets/       定义、依赖、排序、状态
  modules/executions/    start/progress/ack/block/handoff/complete
  modules/context/       按需组装、签名、失效判断
  modules/activity/      事件与cursor
  modules/data/          导出、预检、恢复
  infra/db/              SQL事务与迁移
  infra/http/            认证、响应、限流、request_id
packages/contracts/      JSON Schema、类型、OpenAPI导出
packages/test-fixtures/  不含真实凭据的示例数据
scripts/                 建库、备份、恢复、版本检查
```

共享领域服务只提供明确接口，不让前端直接写数据库；UI/API执行同一状态规则。owner拖拽Done与agent complete都调用同一个完成服务。跨模块事务由应用服务控制，模块不各自提交造成半完成。

## 3. 核心服务接口建议

- ContextService.build(ticketId, principal, options) → ContextSnapshot；verifyCurrent(snapshotId, lockedTicket) → current/stale原因。
- TicketService.prepare(ticketId, actor, expectedVersion) → Ticket；editDefinition(...)统一增加task_version。
- ExecutionService.start(ticketId, actor, expectedVersion, command) → ExecutionResult。
- ExecutionService.complete(executionId, actor, expectedTicketVersion, command) → CompletionResult。
- ExecutionService.handoff(...) → Ticket；释放workspace_claim且增加epoch。
- MutationRunner.run(principal, route, key, bodyHash, handler) → 已提交响应；在同一个事务保存业务结果、event和幂等记录。

函数命名可由工程师调整；不可改变原子性、权限、版本与执行代际的语义。

## 4. 事务和并发

行版本使用 UPDATE ... WHERE id=? AND row_version=? 配合行锁，受影响0行返回版本冲突，不做最后写入获胜。start与complete事务锁ticket；跨ticket依赖变更、层级移动与检查依赖完成时锁project避免「两边各自通过检查」造成环或不一致。所有服务按project→ticket ID排序→execution顺序取锁，事务失败不自动重复外部动作。

workspace_claim表对(project_id,host_label,workspace_label)有唯一活跃约束，仅filesystem执行占用，logical一般任务不占用真实路径锁。结束execution与释放claim同事务。避免使用应用进程内锁作为多实例唯一保护。

不在数据库事务中调用外部AI、仓库、部署服务或任意URL。第一期根本不需要这些调用。幂等冲突的两个并发相同key通过唯一约束串行，失败事务不会留下成功响应。

## 5. 视图与性能目标

目标规模：10个项目、每项目10,000票、2,000节点、总100,000活动事件；5个同时使用的agent和2个浏览器会话。作为第一期验收数据集，不承诺无限扩展。

测试环境建议4 vCPU、8GiB内存、SSD，同机/同网数据库，固定依赖和数据集。普通读p95≤500ms、写p95≤800ms、首屏可交互≤2.5s（本地模拟50ms网络）；context响应512KiB以内。若选用更小主机须实测并记录，不把建议值视为已达到。

优先索引：tickets(project_id,node_id,state,position,id)、executions(ticket_id,state)、events(project_id,sequence)、dependencies两端、project_grants(token_id,project_id)。全文搜索第一期可用数据库搜索或受限ILIKE，中文分词效果单独验收，不引入搜索集群。大列表分页，前端不一次加载所有票正文。

## 6. 迁移和运行

开发、测试、生产数据库独立。迁移脚本版本受控，应用启动检查schema版本，ready在不兼容时失败。发布前备份、先在恢复副本演练迁移；复杂破坏性迁移单独审批，不自动降级数据库。

健康检查区分live与ready；关闭时停止接受新写入，等待正在提交事务完成。日志结构化，记录request_id、actor_id、ticket_id、错误码与耗时，不记录token、完整任务正文或工作目录。

第一期可容器部署，但不强制把开发环境塞进Docker。交付必须提供README、配置示例、注册与账号接入说明、服务初始化、分清用户级与全服务的备份/恢复和升级命令；示例配置只用占位符，部署凭据由用户配置。

## 7. 扩展位置

以后可增加Git校验器、事件通知、MCP适配、团队成员、审阅工作流、AI调度。这些在API/domain服务边界之外接入，不能让未来计划倒逼第一期搭建分布式系统。Git校验器实际接入前，所有代码/部署状态只能自报或人工确认。

## 8. 技术原语参考

[PostgreSQL行锁与事务](https://www.postgresql.org/docs/current/explicit-locking.html)、[HTTP If-Match](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/If-Match)和[Fastify schema验证](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/)支撑相关实现；具体业务规则由本资料包定义。

## 9. 知识与复盘扩展边界

0.10按[第13章](13-knowledge-retrospective.md)增加产品行为，仍保持无模型调用、无调度器的模块化单体。平台提供记录、引用与人工审批，外部AI由用户启动；无需为手动复盘引入队列或运行器。

具体模块、数据模型、引用解析与context失效由DEV-19确定。仓库原件的变更继续走正常代码工作流，平台不远程读取或改写文件；统一入口不意味着集中复制所有正文。

## 10. 托管个人服务扩展

当前产品需要多用户的个人空间隔离，团队仍为未来范围。DEV-20先确定身份/空间授权贯穿HTTP、领域查询、缓存、幂等、events与导出恢复的方式；不因初期免费省略隔离。

旧性能数据集仅供原基线验收，公开服务容量和空间资源限制另定。预留未来产品能力/限制边界，不预建完整支付订阅系统；不自动选用分布式服务或某个隔离技术。

## 11. 双部署与MVP

MIT开源与自行部署为当前交付方向，基础协作和轻量知识使用同源公开核心，不依赖官方账号或许可服务。DEV-20明确两种部署的初始化、注册、迁移、升级和恢复；公开托管保留空间隔离，自行部署不自动开放公网。0.13手动复盘属于MVP；进阶自动化后续。

## 13. 0.13 结构增补待契约化

按[第15章](15-collaboration-mvp.md)补卡父子关系、聚合收口/失效、四栏投影与独立复盘位置、协作session、规划/认领权限和决定/变化读取。仍采用模块化单体建议，首版不引入调度器或聊天系统。旧模块目录与服务方法仅作参考，不可把Node当子卡或将Retro塞入Done执行命令。
