# 历史备份、草稿与干净构建可靠性接收

日期2026-12-06；阶段BASE `825798d3089df5f686474305de4affcf9dd5bb16`。设计及计划：`docs/superpowers/plans/2026-12-06-review-reliability-fixes{,-design}.md`。当前授权分支保留，无merge/push/publish。用户审计文件未改动或纳入本阶段提交，真实provider和产品安装/干净机由用户手动复核。

## 任务及实际验证

- Task1 `05ef115..b153ded`：真实加密schema1/26历史归档先复现清单拒绝2失败，再复现最新版schema校验拒绝2失败；修复后先验证原版本冻结schema、迁移checksum及完整descriptor，再迁移隔离副本并停用权限。原归档/源DB逐字节不变。历史计数、未知表、缺表计数、哈希、未来版本、DDL及迁移checksum篡改均拒绝。28项历史/当前备份、格式与升级保护通过；日志`tmp/reliability-historical-{red,schema-red,final-green}.log`，类型通过`tmp/reliability-task1-final-typecheck.log`。
- Task2 `b153ded..671a4a3`：失败原稿及null删除不被遗忘，显式flush可重试当前失败写入，持续失败仍拒绝不安全离开，旧结果不覆盖新entry。3项RED→6项GREEN，130web通过；日志`tmp/reliability-drafts-{red,green}.log`、`tmp/reliability-task2-web-green.log`。
- Task3 `671a4a3..7b61f4e`：`8624514`将check改为type→build→test→docs。独立源码副本没有api/dist、web/dist、node_modules；最初离线缺vite缓存单独记为依赖可用性失败。锁文件npmci禁脚本联网取得依赖后，旧源码桌面测试实际ERR_MODULE_NOT_FOUND。新源码另建无dist副本，锁文件离线npmci及完整check通过345 API/130 web/18 desktop、类型/构建/文档。原工作区dist未删除/移动。报告`experiments/dev-17/evidence/clean-source-{offline-unavailable,prebuild-probe,full}.json`；初次完整日志`tmp/clean-source-vPVQAQ/full-check.log`。
- Task4：10组契约审计通过`tmp/reliability-contract-tests.log`。一次独立审查及一次实质修复见下节，修复后全新源码`a3f953daff86354e2de070ccd1bfd7fb8f2d3915`的完整check再次通过345 API/133 web/18 desktop、类型/构建/文档；日志`tmp/clean-source-dN5Cxh/full-check.log`。完整结果在`experiments/dev-17/evidence/reliability-fixes.json`。

## 唯一独立审查与实质修复

Reviewer `review_reliability_fixes`，gpt-6.2-astra high/fork none，只读完整`825798d..7b61f4e`。Critical0、Important1、Minor4；根执行者按实际影响维持分级。未二次派审。

Important：flush原先只等待调用瞬间的jobs，期间的新输入可能尚未持久化就放行导航/退出。三项屏障负例先开始flush再编辑（per-key替换、global同key替换、global新增key），`tmp/reliability-review-drafts-red.log`9项中3失败。`a3f953d`改为持续等待相关最新写入，当前失败仍抛出，已被替代旧结果不能冒充当前结果。`tmp/reliability-review-drafts-green.log`9/9，`tmp/reliability-review-web-green.log`133/133；随后上述新源码完整check通过。只有这一轮实质修复。

## Rulings I made

以下按作出顺序记录全部裁决及判断错误的成本。

1. 先修三项源码确认的可靠性问题，避免整体架构重写：符合用户已接受的审计分级。成本：其他审计条目仍须逐项复现，不能把审计全部当真或宣称全部修复。
2. 不自动删除升级恢复点：可能删掉唯一恢复副本。成本：上限管理及私有点取回仍是下一阶段工作，当前仍可能触发上限。
3. 不重复执行此前被拒的可选npx指导包：改用只读[MDN Promise.all](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all)及[then](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/then)参考，不编造guideID。成本：无该指导包覆盖，具体队列边界靠确定性测试证明。
4. 历史表计数允许已知表名的非空子集，当前版本继续严格全量inventory：实际冻结schema及完整descriptor相等校验在迁移前独立验证表集合/计数/哈希。成本：未来删除/改名表时须明确版本兼容策略，不能直接把未知表当合法。
5. 缓存缺失后允许按原锁文件联网取得开发依赖且禁安装脚本：这是开发构建，与用户接手的产品安装/干净机不同。成本：registry可用性及当前平台依赖完整性仍是环境输入，报告保留锁hash与命令。
6. Task3完成记录复用实际无dist源码中的完整check，task-done另跑docs:check，避免仅为元数据重复同一完整套件。成本：后续产品代码变动必须新跑完整套件；本阶段审查修复后已在新源码执行完整check，管理记录另行文档验证。
7. 真实provider/账户/模型由用户手动复核。成本：fixture不能提供真实联合验收通过结论，保持not_run/user_manual_review。
8. 产品安装、干净机及生产灾备未执行。成本：开发源码构建及临时加密归档不证明目标环境可交付。
9. 升级点管理与私有点恢复另做：不混入本阶段或自动清理。成本：对应运行阻断仍明确待修复。
10. 不重审先前阶段、宽泛授权/状态机、其他审计条目或整票关闭：只审本阶段新diff。成本：无全局架构/发布批准，也不把零产出、人工Git确认、有效叶子聚合规则改成报告自行假设的语义。
11. 最终管理记录与修复后验证由执行者负责，无二次审查。成本：须保存精确命令/修订和文档校验，不借候选绿灯推断修复后绿灯；实际修复后完整check已通过。

## Deferred minors

1. current-inventory负例也可能因后续原DB版本不匹配而失败。成本：该负例对未来清单校验退化的定位不够精确；当前清单仍严格，实际还拒绝未知/缺计数及错误版本。
2. 旧源码probe以一般ERR_MODULE_NOT_FOUND判定预期失败。成本：未来无关依赖缺失可能被误分类；保留的本次实际日志确实指出api/dist/local/secrets.js及桌面importer。
3. 验证工具固定日期、每mode固定报告路径。成本：未提交rerun可能覆盖/误标旧证据；本次选择的证据已按commit保存，初次报告完整嵌入reliability记录，最终源码与日志单独明确。
4. 声称未来数据库版本的metadata也走历史子集分支。成本：严格源DB版本拒绝前会先做有界解密/暂存工作；没有未知版本迁移或目标发布。本轮不做次要提前拒绝整理。

## 接收与后续

本地三项可靠性修复接收，不批量关闭软件票，原验收责任不变。用户边界见`docs/2026-12-06-manual-verification-handoff.md`；真实provider、安装与干净机保留not_run/user_manual_review。下一步为升级恢复点可管理与可取回路径、其余经复现的代码问题；不自动删除备份，不为通过检查修改原产品规则。原审计`docs/2026-12-06-ticket-completion-audit.md`保持原样。

归档前完成记录：`Task 4: complete (commits 7b61f4e..64f2d93, tests: node --test apps/web/test/drafts.test.mjs → ℹ duration_ms 54.1433)`。管理记录文档构建/校验通过`tmp/reliability-final-docs-check.log`。保留当前分支继续开发，不重开整合菜单；成本是本阶段尚未merge/push/publish。
