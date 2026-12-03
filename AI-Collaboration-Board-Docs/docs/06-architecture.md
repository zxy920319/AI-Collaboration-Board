# 本地安装与技术架构（0.14）

## 1. 已确认交付与工程默认

首版是用户下载、双击安装器启动的本机应用；不要求用户部署服务、安装外部数据库、注册云账号或购买套餐。主工作区为Projects首页→项目三列看板及嵌入Codex对话。工程默认TypeScript/Fastify本地bridge、打包Node运行时、SQLite与本机附件目录，模块化单体；UI由同源本地服务提供。用户不需预装Node/npm或PostgreSQL。原仓库现有Fastify/PostgreSQL健康服务是工程基础，尚无业务数据库/安装器/会话适配器，不能把本方案写成已实现。

安装器的原生外壳技术、签名/更新通道及平台打包矩阵由DEV-21有界spike锁定；spike不能改为要求用户运行终端安装命令的主要体验。后续开发必须落实进程管理、原生目录选择、数据目录外置、卸载保留数据选择、升级前备份、启动失败可诊断及安全关闭。具体OS发布矩阵须在下载资产中明确；未测试平台不可宣称支持。

```mermaid
flowchart LR
    UI[本机UI / 原生安装入口] -->|同源 cookie + CSRF| Bridge[Fastify 本地 bridge]
    Bridge --> DB[(SQLite + 本机附件)]
    Bridge --> Adapter[Codex App Server 适配器]
    Adapter --> Provider[用户登录的 Codex / 模型服务]
    AI[用户授权的外部 AI] -->|项目受限 token| Bridge
```

本地不等于模型离线；provider可能联网。禁止自动LAN、公网监听和后台自主调度。bridge只启动开发者固定的provider适配进程/安装支持命令，不能提供任意shell API；任务内容不成为可执行命令参数。

## 2. 模块及边界

`projects`管理首页、目录授权、照片元数据；`tickets`管理递归子卡/依赖/状态；`instructions/specs`管理唯一权威原件与修订；`context`构建schema_version=2确定性签名；`executions`实现claim/start/ack/complete/换人；`sessions`实现managed绑定、history、events、provider request；`deliveries`持久保存决定与显式发送结果；`tools`管理项目manifest、版本同步/readiness及独立认证；`references/retrospectives`提供来源/范围与根文档索引；`data`提供完整非秘密逻辑备份、预检及恢复。

UI不直接读写数据库。owner与agent共用领域服务和同一事务校验；前端隐藏按钮不代替后端授权。JSON Schema由开发者维护并生成运行时校验与OpenAPI，禁止编译用户提供的schema。契约字段、示例、验收及实现必须同时变化。当前机器契约为0.14，代码未实现的接口不得在UI伪造接通。

## 3. SQLite事务与领域并发

每次写入用短BEGIN IMMEDIATE事务、foreign_keys=ON、受限busy_timeout；采用WAL并在打包测试中验证一致性。row_version条件UPDATE影响0行返回412。所有多对象变更先校验project，再按ticket ID、execution稳定顺序处理；SQLite单写事务替代旧PostgreSQL SELECT FOR UPDATE，不混用SQL。部分唯一约束保证每票单active、每project+host+workspace单filesystem claim、actor+route+幂等key唯一。

同一事务完成业务写入、project.next_event_sequence分配、审计和幂等响应；不能以普通独立sequence或时间戳冒充提交顺序。依赖/层级无环、父收口失效、恢复停用必须在同事务，防止先检查后写的竞态。progress与state不改变task_version；目标/范围/验收/引用改变使context过期。完成要重算当前签名并确认epoch，任何失败不部分Done。

外部provider调用不在DB事务。发送先持久化Delivery与命令hash，提交后持有单写者调用适配器，再事务写accepted/failed/unknown。崩溃窗口unknown，reconcile读取provider历史/事件再决定；本地幂等不等于provider exactly-once。默认不自动重试或排队发起新轮次。

## 4. Codex App Server主线

App Server承担认证状态、thread history/resume、turn/start、turn/steer、provider approval与流式事件的官方集成；SDK不是嵌入聊天UI。managed session由bridge协调唯一写者；external_import先只读，验证兼容与单写者后再开写。Desktop已有任意thread控制与指定聊天deeplink不保证，分别以capabilities报告，不硬编码猜测协议。

嵌入对话显示history/messages、输入、可信runtime、待审批请求和传输结果。provider request必须匹配requestID/thread/expected turn。resume恢复连接不发起轮次；start和steer分别校验idle与expected turn。用户“保存并交回原AI”保留任务owner、epoch和进度。服务接受、turn结束及工具审批均不能自动完成业务票或确认Instructions。

## 5. 性能、生命周期与失败

初期验收数据集：10项目、每项目10,000票/2,000节点、总100,000事件、5个授权agent与2个浏览器窗口；本机4vCPU/8GiB/SSD，读p95≤500ms、写p95≤800ms、首屏≤2.5秒、context≤512KiB。均为待测目标。列表/历史分页，context复用签名，不无限创建重复快照；中文搜索单独验证。索引覆盖project/state/position、parent_ticket_id、execution state、event sequence、依赖两端、project grants。

进程状态starting/ready/migrating/degraded/stopping由local/app返回。schema不兼容拒绝ready，迁移先备份并在副本演练；关闭停止新写、完成短事务、妥善关闭provider连接。DB失败503不假成功；UI草稿保留且显示过期，离线不排队覆盖业务写。恢复后不自动连接/发送或执行旧provider请求。日志只含request ID/对象ID/错误与耗时，不记录正文、凭据、私人绝对路径。

## 6. 视觉实现与已知有界验证

DESIGN.md为照片自适应瓷白界面、分层透明/遮罩、zh-CN/en和monospace系统fallback的依据；DM Mono随包，SF Mono仅使用系统已有字体不分发Apple字体。背景本机附件持久化与Apply/Cancel不同于当前页面objectURL原型。实际provider传输、安装签名/更新及外部导入单写者互通由有界接入验证阻塞相应发布，不能以mock/UI测试代替。
