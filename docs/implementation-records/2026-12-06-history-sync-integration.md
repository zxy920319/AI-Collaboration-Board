# DEV17 历史同步幂等与本地整合接收

日期2026-12-06，阶段BASE `0111b1bd5c022c87314c59c26ffc9dac3f9b5a40`。设计及计划在`docs/superpowers/plans/2026-12-06-history-sync-integration{,-design}.md`。当前授权分支保留；无merge/push/publish，无真实provider、安装或干净机操作。

## 工作与证据

Task1 `28e0ebd..e114a92`：实际HTTP复现无/非法key仍200、原键重读结果改变、并发后重试不稳定，共4失败。新history-command模块使用原idempotency表保存成功观察收据，精确绑定workspace/owner/method/path/key和规范body。原响应DTO、路由、迁移不变，provider等待不占SQLite事务，失败不写成功收据。日志`tmp/dev17-history-command-red.log`→`tmp/dev17-history-command-green.log`，15项相关测试通过。

Task2 `e114a92..7a63771`：12项命令、8文件50项受控整合通过。真实文件数据库关闭重开后无provider配置也可重放原收据；缓存及等待中权限、失败重试、不持锁等待得到局部验证。测试夹具显式store:undefined触发exactOptionalPropertyTypes失败，后续`aef588b`改为条件展开属性，类型检查通过。日志`tmp/dev17-local-integration-targeted.log`、`tmp/dev17-task2-typecheck{,-green}.log`。

Task3候选完整检查338 API/125 web/18 desktop及类型/构建/文档通过，10组Python审计通过。日志`tmp/dev17-review-full-check.log`、`tmp/dev17-review-contract-tests.log`。完整证据与18AT的输入、预期、观察、本地子场景及未运行边界在`experiments/dev-17/evidence/local-integration.json`，说明在`experiments/dev-17/README.md`。所有整项AT仍not_run，DEV17不因本阶段修复done。

## 唯一独立审查与一次实质修复

Reviewer `review_history_sync_integration`，gpt-6.2-astra high/fork none，只读完整阶段`0111b1b..aef588b`。用户插入文件评估任务时审查被中断，随后同一上下文继续；不是第二次审查。Critical0、Important3、Minor1；按真实影响维持分级，未再次派审。

新增确定性HTTP失败，`tmp/dev17-review-fixes-red.log`15项中3失败；一次修复后`tmp/dev17-review-fixes-green.log`15/15通过，类型检查`tmp/dev17-review-fixes-typecheck.log`通过：

1. 等待者在共享promise成功和失败时都校验自己的当前权限。仅原请求owner失权时，有效等待者可用自己的权限安全重读；真实provider故障仍共享失败。用“原请求失权而等待者有效”及“provider失败时仅等待者失权”分别RED→GREEN验证。
2. 仅在SQL收据操作边界将存储故障转换为503 SERVICE_UNAVAILABLE/retryable，失败回滚且没有成功收据；原key在恢复后可成功并重放。SQL trigger注入失败RED→GREEN。
3. 并发测试以实际receipt lookup作为join信号，替换单次setImmediate推测；改变body的409在原read释放前收到。明确的等待屏障使上述共享失败问题可稳定重现。

修复后最终完整`npm run check`实际341 API/125 web/18 desktop、类型/构建/文档全部通过，日志`tmp/dev17-review-final-full-check.log`。GAP20-HISTORY-KEY本地运行接收；整票AT与人工复核不由此通过。

## Rulings I made

按作出顺序保留全部裁决及判断错误的成本。

1. 按既定DEV17/24缺口和用户连续开发指令执行，不重开设计问答。成本：只授权有界实现判断，不包含外部账户或系统配置操作。
2. 历史同步保持观察命令，不套用send effect。成本：成功收据提交前崩溃可能安全重读历史；本地分页checkpoint与消息去重须维持，不能声称外部动作已投递。
3. checkAuthority先于幂等查找；改变body先返回key冲突，原数据返回前再检查当前session/thread/目录。成本：已认证owner可能先看到key冲突而非thread不匹配，但不向其他actor或失权调用者泄露原数据。
4. 依赖模块局部成果允许开始有界DEV17整合，不把全部依赖票视为done。成本：DEV17与发布验收仍需明确的外部/整体验收接收。
5. 真实provider认证/模型/审批/单写者/断线/交回移交用户手动复核。成本：保留user_manual_review/not_run，不能由fixture声称真实集成通过。
6. 实际安装/升级/卸载/干净Windows移交用户手动复核。成本：目标环境可发布性不由Agent验证，必要产物及说明仍开发。
7. 真实两目录交换commit、生产灾备、参与者试跑、参考硬件性能、手工辅助技术没有运行。成本：受控测试不代表这些条件通过；外部验收缺口必须继续展示。
8. 未运行突然杀进程和多个API进程共享数据库。成本：证据仅覆盖提交后关闭重开、分页RPC失败恢复；不承诺每条指令处崩溃或多进程恰好一次观察，单实例边界独立验证。
9. 整票DEV17/发布、早前DEV19/20/28和候选后管理记录超出本次审查。成本：只接收当前局部运行修复，最终管理记录还须实际文档校验，不借此重审旧阶段或批量关票。

## Deferred minors

AT079矩阵source列表漏列history命令测试，AT080source列表为空，尽管对应命令结果及既有文档审计证据实际存在。成本是逐行追溯较弱；JSON的整体验证命令、历史/当前结果和本归档保留，不把空source当作完整AT通过。此项不进入实质修复。

## 用户复核边界与后续

用户明确要求跳过真实provider联合验收、安装及干净机，详见`docs/2026-12-06-manual-verification-handoff.md`。不再因这些场景要求登录或执行安装；保留not_run/user_manual_review。继续已确认的旧备份兼容、升级恢复点可管理性、草稿失败恢复及干净构建可靠性，先取得失败复现，再做小步修复。审计中涉及零产出复盘、owner确认Git事实及父卡逐层验收的分歧须遵守当前契约，不能照单改写产品语义。用户提供的`docs/2026-12-06-ticket-completion-audit.md`保持原样，不随本阶段提交。

归档前完成记录：`Task 3: complete (commits 7a63771..e2c6400, tests: node --experimental-strip-types --test apps/api/test/history-sync-command.test.ts → ℹ duration_ms 13059.3423)`。最终管理记录经`npm run docs:build`及`npm run docs:check`通过，日志`tmp/dev17-archive-docs-check.log`。
