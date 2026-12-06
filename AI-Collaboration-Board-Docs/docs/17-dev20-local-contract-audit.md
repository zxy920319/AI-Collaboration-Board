# DEV-20 本地域与API契约差异接收

日期：2026-12-06。基线0.14；独立接收前checkpoint，DEV-20仍为in_progress。本报告接收规格差异和软件责任，不将文档校验写成软件验收。输入为[领域模型](03-domain-data.md)、[API契约](05-api-contract.md)、[验收矩阵](08-acceptance.md)、[实施票索引](../contracts/implementation-tickets.json)及[DEV-19语义表](16-dev19-retrospective-contract-audit.md)。

## 差异及责任

| 编号 | 观察、处理与证据 | 接收边界 |
|---|---|---|
| D20-01 | README仍写91项；实际OpenAPI与文字路由表均为137。修正摘要为137，294个命名schema不变 | 无新增路由、请求/响应正文或迁移 |
| D20-02 | 公共文字错误地将provider reply归入session ETag。`conversation-native.ts`先查pending request并match其etag，网页同样使用request.etag | 文字改为provider request ETag，reply添加`x-etag-resource=provider_request`及说明；thread/turn/授权校验不变 |
| D20-03 | 候选create/review/implementation漏列Idempotency-Key；review/implementation漏列If-Match。`candidates.ts`已有command及match | 补现有公共header引用，不修改运行实现；候选不可自批和当前原件证明继续生效 |
| D20-04 | history/sync漏列Idempotency-Key；`conversation-native.ts`该路由直接respond/historySync.read，未走command | 补规范声明，保留公共幂等要求；运行差异以GAP20-HISTORY-KEY交DEV-24/17，见下节，不能计软件pass |
| D20-05 | 领域开头仍称PostgreSQL/仅健康服务，而已有SQLite模块及迁移 | 修正为当前技术和局部实现范围；安装、未来schema拒绝与真实升级仍须独立验收 |
| D20-06 | 所有当前84FR/80AT均有code票责任，文档票不能代替实现票 | 完整只读清单见[责任快照](../contracts/contract-audit-responsibility.json)；审计从当前索引计算并拒绝只有文档责任的条目 |
| D20-07 | 命名请求与成功JSON、闭合对象、嵌套对象/数组和组合schema逐项遍历 | 137操作、294命名schema、361对象/属性约束出现位置；外层闭合的DependencyCheck同实例oneOf细化合法，子属性必须独立闭合；不等于通用JSON Schema验证器 |

## 本地边界走查

代码与测试位置均相对仓库根。表内是契约和局部证据入口，尚未执行的真实环境场景不由代码阅读推断通过。

| 范围 | 契约约束与实际证据入口 | 后续软件责任 |
|---|---|---|
| 身份/本地空间 | `LocalApp`、bootstrap/owner、Agent/token/grant命名形状；`local-app.test.ts`验证一次配对、cookie CSRF及owner能力；无云注册前置 | DEV-01/06/22；真实首次安装DEV-21/18 |
| SQLite/生命周期 | 事务、版本迁移与未来schema拒绝；`store.test.ts`、`upgrade.test.ts`、`local-secrets.test.ts` | DEV-22/16/32；真实升级/回退不能由结构验证代替 |
| 嵌套任务 | parent与node分离，同项目无环/深度限制、叶子执行、普通拆票和父收口；`hierarchy.test.ts`、`executions.test.ts`、`completions.test.ts` | DEV-03/08/11/26；整体验收DEV-17 |
| 会话/provider | Agent/session/thread独立，binding/resume/send用session版本，reply用provider request版本，reconcile用delivery版本；`conversation-writes.test.ts`、`provider-effects.test.ts` | DEV-24/25；受控transport不是真实登录、单写者和可靠交回证据 |
| 工具/Instructions/context | 固定manifest版本与readiness，唯一发布原件、显式ack、context签名与ticket写入标签分开；`tools.test.ts`、`instructions.test.ts`、`context.test.ts` | DEV-07/31；实际可信下载、授权及模型遵从仍需各自证据 |
| 资料/正文/图片 | References引用不自动抓URL；Spec保留导入来源与发布版本；图片有限制且项目隔离；`specs.test.ts`、`references.test.ts`、`attachments.test.ts` | DEV-04/29；不能把路径字符串当目录授权 |
| 导出/恢复/备份 | 命名Export schema、历史原件及关系、凭据/有效授权/重放排除、inactive恢复；`export-contract.test.ts`、`imports.test.ts`、`backup-restore.test.ts` | DEV-15/16；安装环境与灾备演练DEV-17/18/32 |
| 鉴权/并发/错误 | owner cookie+CSRF或当前受限bearer；400/401/403/404/409/412/413/422/428/429/503及命名错误响应；公共幂等与强版本标签、epoch/context另行校验 | DEV-06/08/17/22；审计只检查指定声明，非所有运行路由/错误码一致性证明 |
| 活动与投递关联 | 原子命令记录事件、ID/version关联；provider effect与可信观察分开，accepted不是任务完成，unknown先对账 | DEV-09/13/14/24/25；真实断线、重启和同thread交回DEV-17 |

## GAP20-HISTORY-KEY：明确未关闭的实现差异

规范要求所有业务POST/PATCH携UUID Idempotency-Key（bootstrap/logout除外）。历史同步即使不发送新输入，也没有获得豁免。当前源码路由缺少command收据执行；本次只补齐机器声明，未修改运行代码，也未声称实际请求已符合规范。

责任接收：DEV-24实现、DEV-17整体验收。在已有独立临时store/受控transport中先复现无key/非法key拒绝缺口，再补当前授权下的命令收据；验证相同actor、完整路径、key及body原结果重放，同key不同body冲突，不重复导入消息或写新事件，撤权不能凭旧收据读取。同步读取provider线程不应在SQLite事务中等待外部调用；任何改动必须保持当前权限、session/thread关联和未知结果边界。这里给出要求与负例，不预判具体实现或把它缩成文档修复。

## DEV-20逐项责任映射

| FR / AT | 当前code责任票 | 仍需保留的真实验收 |
|---|---|---|
| FR-080 / AT-044 | DEV-01、DEV-22 | 干净安装、初始化中断恢复 |
| FR-081 / AT-045 | DEV-01、DEV-22 | 单owner、独立项目和隐私 |
| FR-082 / AT-046 | DEV-06、DEV-17、DEV-22 | 跨项目列表、缓存、游标及幂等全路径隔离 |
| FR-083 / AT-047 | DEV-06 | token/session/grant冒用与自批负例 |
| FR-084 / AT-048 | DEV-15 | 冲突历史ID、跨项目引用、秘密注入恢复 |
| FR-085 / AT-049 | DEV-01、DEV-18 | 安装到一次真实AI任务及错误恢复 |
| FR-086 / AT-050 | DEV-01 | 无支付/官方账号的核心流程，provider费用边界明确 |
| FR-087 / AT-051 | DEV-17、DEV-18、DEV-22 | 回环安全、目录权限、生命周期及备份 |
| FR-090 / AT-054 | DEV-16、DEV-18、DEV-32 | 双击安装、升级、保留/清理及完整闭环 |
| FR-091 / AT-055 | DEV-12、DEV-18 | 首版功能清单、续接、复盘及后续范围 |
| FR-098 / AT-062 | DEV-03、DEV-06 | 规划授权、来源版本、自批及越权 |
| FR-099 / AT-063 | DEV-06、DEV-08 | 多session/多客户端竞争、转交后旧写入 |
| FR-100 / AT-064 | DEV-07 | 祖先约束、context失效、越权cursor及ack后变化 |
| FR-103 / AT-067 | DEV-15 | 嵌套与历史恢复、非法引用和inactive |
| FR-116 / AT-080 | DEV-17、DEV-18、DEV-32 | 原型/构建/真实adapter及发布门槛分开接收 |

完整84FR/80AT责任快照仅用于追踪，不记录软件pass。所有实际AT仍由代码票依据输入/预期/观察/pass或fail或not_run接收。

## 禁止沿用的旧路由与概念

当前API没有`/auth/register`、`/auth/login`、`/auth/password-login`、`/billing`、`/users`、`/tickets`集合或`/workspaces`全局租户入口。新票通过项目内集合创建；已有`/tickets/{ticket_id}`等对象路径继续保留并校验项目授权，不能误删。无团队邀请/套餐/公网部署前置；Retro不是第四栏；交回不释放业务归属。`14-hosted-product.md`等明确历史材料保留历史语境，不作为当前路由依据。

## 可复现验证及限制

从仓库根运行`python -m unittest discover -s AI-Collaboration-Board-Docs/tools -p test_contract_audit.py -v`、`python AI-Collaboration-Board-Docs/tools/audit_contracts.py`、`npm run docs:build`及`npm run docs:check`。docs:check现加入只读语义审计；5组正/负例仍单独运行。原9项失败及旧基线hash保存在`contracts/contract-audit-pre-reception.json`，不要改写为成功历史。

只读审计当前errors为空，`software_acceptance=not_evaluated`。它不运行服务、不访问账户/模型/用户目录、不判断真实provider、安装、全部错误码或生产数据。干净Windows验收此前被用户跳过，保持not_run；真实Codex/审批/断线、手工辅助技术、升级分发和使用试跑仍由DEV-17/32/18及各模块承担。此checkpoint须待同阶段一次独立复核后才能关闭文档票。

## 最终文档接收（2026-12-06）

以上保留步骤checkpoint与初始差异语境。现经本阶段一次独立复核，5项实质审计漏检均经RED→GREEN修复，10组审计测试通过，当前CLI零文档错误。DEV-19/20仅文档责任接收为done；软件AT不随之通过。保留2项次要问题、全部裁决及真实环境限制见仓库根`docs/implementation-records/2026-12-06-contract-baseline-audit.md`，验证结果见[验证记录](../contracts/contract-audit-verification.json)。
