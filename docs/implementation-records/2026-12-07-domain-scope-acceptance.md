# DEV02/03/05/10/11 逐项范围接收

本接收只覆盖各票在0.14规范承担的职责。输入为924f4c7加当前可定位工作区；新阶段生产改动为备份图校验工作量、项目计数/摘要复用有效叶子扫描，以及原生启动流水线，相关领域语义未改。前置票的可用接口已有实际证据，前置票尚存的安装/UI联合验收不转记为本票失败或通过。最终用户试跑、外部辅助技术、公开发布均另记。

本次实际命令及结果：

- `node --experimental-strip-types --test apps/api/test/hierarchy.test.ts apps/api/test/transitions.test.ts apps/api/test/instructions.test.ts apps/api/test/sessions.test.ts apps/api/test/context.test.ts apps/api/test/executions.test.ts apps/api/test/completions.test.ts apps/api/test/specs.test.ts`：44/44通过，`experiments/dev-32/evidence/independent-closeout/domain-acceptance.log`。
- 补充领域验证：`hierarchy.test.ts completions.test.ts delivery.test.ts lifecycle.test.ts`：29/29通过，`acceptance-supplement-green.log`。首次补充命令因测试夹具创建子卡后仍使用旧父ETag，收到预期412而未进入注入点；已刷新父ETag后证明晚期故障回滚，不改产品条件写规则。原失败日志保留为`acceptance-supplement.log`。
- 另补8/9层与归档后写入断言，`hierarchy-final.log` 6/6通过；随后项目摘要共享扫描与项目/活动回归`project-overview-green.log` 14/14通过。最终完整门禁另行记录，不以尚未运行的结果预先接收。

| 票 / 强制场景 / AT责任 | 输入、预期与观察 | 证据 | 接收 |
|---|---|---|---|
| DEV02 强制1 / AT003、056 | 合法分类8层、票据深链，9层/自身后代/跨项目/祖先依赖拒绝；稳定ID及刷新/服务重开保留。 | hierarchy.test.ts及hierarchy-final.log；domain-regression-2026-12-07/dev-02/command.log的8项真实浏览器场景 | pass |
| DEV02 强制2 / AT005、061结构职责 | 活跃子树移动/归档拒绝；对子树最后一个后代UPDATE注入故障，全部record、node_id和事件计数与操作前一致；去掉触发器后同ID全树移动成功。归档祖先禁止新业务写。未完成引用Spec归档保护由specs.test.ts验证。 | hierarchy.test.ts新故障用例及specs.test.ts archive guard | pass |
| DEV02 强制3 / AT004、061聚合职责 | 实际API完成3票，保留2todo、1blocked、1cancelled、1archived，加Node/Spec；结果3/6、ratio0.5。全取消为空；新增/恢复子卡及重开使旧祖先收口失效，原证据保留。 | completions.test.ts新增精确聚合/恢复用例与既有全取消/重开；hierarchy.test.ts元数据不失效用例 | pass |
| DEV03 强制1 / AT007、012 | 草稿可存，缺字段/代码仓库prepare422不部分写；有效general进入todo。Done直接start409；有理由重开产生新execution且旧成果可读。 | transitions.test.ts准备/重开；completions.test.ts real accepted completion；DEV03真实浏览器6项 | pass |
| DEV03 强制2 / AT008、009 | 并发A→B/B→A仅一方成功，自/祖先依赖拒绝；todo/cancelled不提供可完成依赖，已完成依赖须明确核对。消费者已运行时新增父范围后context拒绝；依赖结果历史不被擦除。 | transitions.test.ts competing edges；context.test.ts oversize/dependencies；completions.test.ts dependency context/closure | pass |
| DEV03 强制3 / AT010、011、062 | 实际session凭据、plan grant、来源版本/理由；缺理由和改grant/assignee/archive、自发布规则拒绝。旧验收snapshot complete409 CONTEXT_STALE，已有progress保留；显式ack后仍须满足新增AC才成功。 | sessions.test.ts三项；executions.test.ts权限认领；completions.test.ts新增active definition用例 | pass |
| DEV05 强制1 / AT021、074指令职责 | 中文、CRLF→LF、尾空格保留的sha256可重放；v2不改v1，数据库历史触发器拒绝修改。 | instructions.test.ts immutable publication；specs.test.ts normalization；DEV05浏览器发布/重启3项 | pass |
| DEV05 强制2 / AT021 | 规划AI可写允许范围但不能编辑/发布权威Instructions；owner发布v2后旧ack仍是v1，不能假装同步；旧snapshot complete409，当前ack后完成成功。 | sessions.test.ts planning grants；completions.test.ts新增instruction变化用例 | pass |
| DEV05 强制3 / AT074 | 当前发布与下一草稿分离；普通GET不产生ack，显式逐session确认才能更新核对版本；离线/未读不推断已同步。 | instructions.test.ts draft reads；sessions.test.ts ack隔离/旧版本拒绝；DEV13当前指令页面既有48项浏览器证据 | pass |
| DEV10 强制1 / AT017、018 | code仓库/base/result/强制AC门槛，general独立正文；真实Git bundle保存baseline/A/B与祖先关系；实际界面提交canonical枚举。 | completions.test.ts；installed-completion-2026-12-07/ui-results.json的6项及git-results/bundles | pass |
| DEV10 强制2 / AT017 | 叶子及父收口晚期故障：票、事件、成果与幂等记录全回滚；相同key重放不重复。 | completions.test.ts atomic complete / parent rollback | pass |
| DEV10 强制3 / AT012、059、061收口职责 | 子卡完成不自动Done；显式收口逐条件校验；重开/新增/恢复退出Done保留历史。聚合按有效叶子，祖父显式验收不偷偷验收中间父。 | completions.test.ts；verify-audit-leaf-semantics.ts及audit-claim-reproduction-2026-12-07.log | pass |
| DEV10 强制4 / AT059授权职责 | owner或本项目complete session可收口；错session/grant/旧context或后代签名拒绝；父卡不伪造execution，session不能代确认merged。 | completions.test.ts session completion and parent closure / integration target | pass |
| DEV11 强制1 / AT019 | work_completed可Done但不等于merged；精确commit/分支的owner确认才满足merged。真实受控Git与本地HTTP预览有原件，明确非生产部署。 | completions.test.ts code result；delivery.test.ts；DEV11真实浏览器14项及source-results/Git bundles | pass |
| DEV11 强制2 / AT020 | AI报告保持reported而非confirmed；错commit不改变当前结果；owner确认与撤销有不可变来源审计，目标变更不复用旧确认。 | delivery.test.ts ended author / owner precedence / historical target；completions.test.ts changing integration target | pass |
| DEV11 强制3 / AT019、020 | review rejected必须原子重开，注入故障保留原状态；不提供deployed完成门槛，发布观察独立。 | delivery.test.ts rejection rollback；schema完成门槛枚举；DEV11实际UI owner/revoke/reopen | pass |

范围裁决：DEV11不要求把本产品发布到生产或替用户合并真实工作仓库。规范明确“不引入托管部署流水线前置要求”；已以真实受控Git/HTTP原件验证其来源状态行为，生产发布留在交付票。DEV03/05的服务端授权/版本门槛用实际SQLite/HTTP验证，不宣称能强迫外部模型服从所有自然语言。
