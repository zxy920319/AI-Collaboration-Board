# DEV19/20 契约核对与文档接收记录

日期2026-12-06。阶段BASE `1ac0a6acf28b921dc6cc32ebd198599400fc3547`；设计及计划在`docs/superpowers/plans/2026-12-06-contract-baseline-audit{,-design}.md`。当前授权分支保留，无merge/push/publish。本阶段没有产品运行、数据库迁移、账户、模型或系统配置改动。

## 接收结果

仅DEV-19/20文档票done，软件AT不因复核通过。137操作/294命名schema/361对象或属性细化、84FR/80AT代码责任已核对。初始9项差异保留原证据，修正摘要、provider request ETag、候选头声明和历史同步规范声明。历史同步实际缺少收据强制执行，GAP20-HISTORY-KEY已交DEV-24实现/DEV-17验收，未写为pass。

仓库根相对证据：

- `AI-Collaboration-Board-Docs/docs/16-dev19-retrospective-contract-audit.md`：D19-01..12及11FR/11AT责任、来源与零产出、原件发布和恢复边界。
- `AI-Collaboration-Board-Docs/docs/17-dev20-local-contract-audit.md`：D20-01..07、本地域边界、15FR/15AT责任、禁用旧路由和运行差异。
- `AI-Collaboration-Board-Docs/contracts/contract-audit-pre-reception.json`：原9项失败和原OpenAPI哈希，未改写历史。
- `AI-Collaboration-Board-Docs/contracts/contract-audit-responsibility.json`：当前全部84FR/80AT的code责任清单。
- `AI-Collaboration-Board-Docs/contracts/contract-audit-verification.json`：命令、实测结果、审阅范围和not_run边界。

## 任务与验证

Task1 `839c34d..7be5573`：只读标准库审计器。模块不存在RED、仅注释占位RED，再到5组GREEN；有效闭合DependencyCheck细化不误报。当前审计纳入docs:check。

Task2 `7be5573..3615166`：语义差异表、全部DEV19责任、历史原件与LF发布区别；六个针对性软件文件实际42/42通过。日志`tmp/contract-audit-dev19-focused-software.log`。

Task3 `3615166..e5aaabc`：规范差异、责任清单、机器声明和GAP交接；5组测试、CLI及69份Markdown检查通过。日志`tmp/contract-audit-task3-final-tests.log`、`tmp/contract-audit-task3-docs-check.log`。

Task4：一次fresh只读审阅（agent `review_contract_baseline`，gpt-6.2-astra high，无上下文fork），范围整个本阶段BASE至`e5aaabc9f8ea4e052aed714340f275688640e3fd`。无Critical、5 Important、2 Minor；根执行者按实际影响保持此分级。一次实质修复见下节，未再次派审。

候选完整`npm run check`实际326 API/125 web/18 desktop、类型/构建/文档全部通过，日志`tmp/contract-audit-review-full-check.log`。修复后10组审计全通过；修复后最终完整`npm run check`也实际326 API/125 web/18 desktop、类型/构建/文档全部通过，日志`tmp/contract-audit-final-full-check.log`。所有计数仅说明这些检查的范围，不表示全部AT通过或可发布。

## 一次实质修复

新增5个独立测试，先观察`tmp/contract-audit-review-material-red.log`的5失败，再修实现，`tmp/contract-audit-review-material-green.log`10/10通过。

1. 只有spike承担FR-106/AT-070不能当code责任；改为精确`kind=code`。
2. 删除JSON requestBody、成功content或整个成功响应必须失败；仅bodyless logout及已声明图片二进制附件有明确例外。
3. 无约束items的array不得藏任意JSON；同实例组合继承约束，嵌套属性仍独立检查。
4. 精确`/workspaces`集合与其后代均属退役路由；负例修正摘要后独立断言RETIRED_ROUTE。
5. binding、resume、send必须各自声明If-Match；独立移除版本头而保留幂等头的负例分别失败。

## Rulings I made

以下按作出顺序保留所有裁决及判断错误的成本。

1. 按现有DEV19/20执行，不重开设计问答：用户明确连续开发，票已规定范围。成本：文档边界判断须受现有0.14约束，不能代作新产品决定。
2. 保留Instructions/Spec明确发布时的LF规范化，同时区分草稿/导入原件：运行源码已规定该行为。成本：维护不同内容表示与摘要的说明；不能以改源字节解决措辞。
3. 不因history/sync为读取而豁免公共幂等要求：保留规范并明确交接实际实现差异。成本：文档done后仍有DEV24/17运行工作，不能伪称软件pass。
4. 复核暂不判运行历史同步收据：已定位源码及责任，本阶段只做规范接收。成本：真实请求缺口尚未修复/验收，下阶段必须先复现再修。
5. 真实provider认证、模型、断线、单写者及交回保留实际集成门槛：fixture和源码不能替代。成本：仍可能暴露集成问题，不可发布推断。
6. 安装、升级、灾备、辅助技术及计时使用保留环境/参与者证据：本阶段没有这些操作。成本：相应票不能因文档接收结案，干净Windows被跳过仍not_run。
7. 通用JSON Schema、穷尽运行路由/错误一致性及软件AT超出有界规格审计：保持明确scope。成本：审计绿灯不保证全部输入与运行行为，需要对应软件测试。
8. 不复核已接收DEV28；票状态、数量及归档在候选后由执行者处理：避免重复审查，保留完整历史范围。成本：新文档统计需实际校验，旧阶段及发布不由本次审阅担保。
9. 保留当前分支并继续开发，不重开整合菜单：符合用户连续开发指令；旧main整合授权此前已履行。成本：当前新增成果尚未merge/push/publish。

## Deferred minors

- DEV19差异表把“空正文需非空receipt”简写为RetroPatch约束；机器schema允许部分PATCH，条件实际由`retrospectives.ts`对合并后记录验证。成本：客户端读者可能混淆schema局部验证和服务端状态验证；本文明确记录，原表措辞本轮不改。
- 旧current-baseline单测仍允许历史9项错误类别，部分原负例只断言有错；严格CLI仍在docs:check检查当前零错误，新增5组独立负例明确断言目标code。成本：仅单跑原单测可能漏掉历史声明回归，必须保留CLI gate；本轮不做次要测试整理。

## 下游交接

接下来DEV17运行级安全、并发与端到端整合，先取得GAP20-HISTORY-KEY失败及修复证据；DEV32完成当前业务安装包、升级/卸载/许可证，DEV18做用户安装试跑及交接。各票依赖和原验收责任不改；真实provider及环境待验收不能用完成票数换算百分比。本阶段结束后是2文档done/27in_progress/3planned，无软件票批量done。

归档前最后完成记录：`Task 4: complete (commits e5aaabc..14ac26a, tests: python -m unittest discover -s AI-Collaboration-Board-Docs/tools -p test_contract_audit.py -v → OK)`。最终文档构建与校验另已通过`tmp/contract-audit-archive-docs-check.log`。当前阶段工作目录只包含自身临时brief/ledger/review材料，完成后删除，以上归档保留任务范围、裁决和证据。
