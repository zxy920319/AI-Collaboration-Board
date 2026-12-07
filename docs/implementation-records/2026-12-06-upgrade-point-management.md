# 升级恢复点管理本地接收

开始日期2026-12-06，接收日期2026-12-07（Europe/London）。阶段BASE `71c22ffd9dd5c628644548dd7f2fd6acb49db769`；最终产品修复 `d1679b5d7267ec9da41db83f4d6a451f770b7772`。设计和计划位于 `docs/superpowers/plans/2026-12-06-upgrade-point-management{,-design}.md`。当前授权开发分支保留，没有merge/push/publish；用户审计文件保持原样且未提交。

## 已接收行为及验证

辅助SQLite内核租约保护启动升级与原生管理，业务DB不跨用户交互持锁。租约回调结束后方法拒绝；实际自有子进程被终止后可重新取得。辅助库不提交nonce，采用连接内MEMORY回滚日志；未知journal/wal/shm在打开SQLite前拒绝并保留。

目录仅提供封闭UUID/location/ETag选择。显式归档保留逐字节一致密文、原说明和另行回执后释放活跃位置，使五个点的上限可恢复；没有自动删备份。中断后复用已验证成员，仅暂存缺少的成员，完整副本在无额外点大小可用空间时仍可续作。释放前复核原件及全部归档成员；发布后被删除/改写则拒绝并保留当前原件。

原密钥仅在用户显式取回时读取，缺失不重建。schema1/26实际加密点均按原版本冻结schema、checksum/descriptor及owner/workspace验证，再复用正常物理恢复发布新的停用副本。原DB、密文、密钥及当前本地草稿不变；升级点只有数据库，所以恢复的本地编辑草稿为空，明确提示原草稿留原处。取回/打开/重试是分开的选择；仅本次启动打开已验证的直接子副本，不覆盖原工作区或持久切换默认位置。

损坏的单个恢复区显示有界中英警告，独立有效归档/副本仍可选择；顶层私有根失效仍拒绝。已知来源schema/graph/checksum/image/identity等失败可进入原生管理，未知异常保持原错误。取消默认，不暗发provider。原生结果不接受路径或多余字段，密钥不进入窗口协议或日志。

候选 `a5a70ba`完整358 API/133 web/29 desktop及10Python审计通过。一次fresh审查使用gpt-6.2-astra high/fork none；因额度中断后由同一审查者补完同一未改源码，不是二次审查。最终0Critical/4Important/3Minor，执行者按实际效果维持分级。4项实质问题的14个新测试先失败再通过：归档成员删除/改写6项、未知辅助库旁文件3项、低空间续作3项、来源错误与损坏区域可达性2项。一次修复后API相关32、桌面31通过；没有二次派审。

修复源码 `d1679b5`完整 `npm run check` 370 API/133 web/31 desktop、类型/构建/文档全部通过，`tmp/upgrade-points-review-full-check.log`；另10Python契约审计通过 `tmp/upgrade-points-review-contract-tests.log`。负例日志 `tmp/upgrade-points-review-{archive,lease,space,routing}-red.log`，专项通过 `tmp/upgrade-points-review-{api,desktop}-green.log`。完整有界证据 `experiments/dev-16/evidence/upgrade-point-management.json`。实际Windows Forms交互没有执行，四个脚本片段仅静态解析。

## 任务记录

- Task 1: complete (commits ca9ee51..717b02d, tests: node --experimental-strip-types --test apps/api/test/upgrade-points.test.ts apps/api/test/upgrade.test.ts → ℹ duration_ms 5834.8479)
- Task 2: complete (commits 717b02d..6e41fac, tests: node --experimental-strip-types --test apps/api/test/upgrade-points.test.ts apps/api/test/upgrade.test.ts apps/api/test/backup-staging.test.ts → ℹ duration_ms 10202.6974)
- Task 3: complete (commits 6e41fac..8625871, tests: node --experimental-strip-types --test apps/api/test/upgrade-points.test.ts apps/api/test/backup-historical.test.ts apps/api/test/backup-restore.test.ts apps/api/test/backup-format.test.ts apps/api/test/upgrade.test.ts apps/api/test/backup-staging.test.ts → ℹ duration_ms 20478.8201)
- Task 4: complete (commits 8625871..a5a70ba, tests: npm run test -w @collaboration/desktop → ℹ duration_ms 16376.0782)

## Rulings I made

以下保留全部裁决原文，依作出顺序排列，每项含原因及判断错误的成本；包括审查者明确未判断的5个边界。

1. Ruling: implement explicit archive and isolated recovery, not automatic pruning/current rollback — user accepted source-confirmed reliability triage and preserving recovery data is required — cost is archived points consume disk and UI must expose clear selection/draft limits; no silent oldest deletion.

2. Ruling: private points contain DB only, so recovered native drafts are empty and original drafts stay untouched — inventing a historical draft snapshot would be false — cost is user must review original native drafts separately, visible in native guidance and returned policy.

3. Ruling: skip actual native manual/installed-product/provider acceptance — current user delegates those manual groups — cost is source/unit/owned integration proof only, not a whole-ticket/release pass.

4. Ruling: use a dedicated auxiliary SQLite kernel lock instead of manually reclaiming PID files — process exit releases it atomically, removing stale-delete races and reclaimer artifacts — cost is one tiny reserved private lock file and an EXCLUSIVE transaction on that auxiliary file only; board.sqlite remains unlocked throughout native user interaction, tested with a separate business BEGIN/ROLLBACK. Its frozen schema/app-id/version and empty committed state are validated before writes; malformed/reparse files preserved. No persisted business migration or lock-row commit.

5. Task1 additional source preservation RED1 cold invalid secret/future left advisory metadata; readonly preflight before first advisory creation then full under-lease recheck fixes without weakening existing test. Ruling: cold startup verifies source/frozen schema/original secret before initializing the auxiliary lock file — invalid source must leave even directory entries unchanged — cost is duplicate readonly preflight/secret predicate evaluation on first-ever startup; authoritative validation repeats under kernel lease before data writes.

6. Ruling: archive stores a durable source-selection receipt separate from immutable original report — original active ETag cannot be reconstructed after copy changes inode/mtime — cost is one bounded receipt per archived point; it enables original-selection retry without trusting a missing active path or changing report bytes. Original backup data remains in verified archive, not automatically deleted.

7. Ruling: reframe authenticated private DB point into temporary normal physical-backup container with one-time random password and original point UUID — reuses existing strict inactivation/publication/rollback instead of a second restore pipeline — cost is conservative8×ciphertext temporary-space check and extra local crypto/I/O; original key/password never returned/logged. Empty native drafts are explicit DB-only policy, not a historical snapshot.

8. Ruling: add explicit native Open for generated/existing ready recovered-UUID children, with canonical marker/report checks and session-local launch directory only — a recovery copy must be usable without requiring terminal/environment edits — cost is default original directory remains unchanged on later launch, so user must explicitly reopen the chosen copy; never automatic/current overwrite. Native key reader must precheck existing secret file before any Vault constructor to preserve missing-key directories.

9. Final: Ruling: actual Windows Forms rendering/focus/accessibility/operator interaction remains user manual — controlled decisions and static parser provide no interactive pass — cost is native usability needs user observation.

10. Final: Ruling: installed upgrade/uninstall/clean machine remain user manual — source check cannot substitute target environment — cost is no release acceptance.

11. Final: Ruling: live provider/account/model/production recovery remain unrun — explicit user scope — cost is no external continuity/disaster-recovery proof.

12. Final: Ruling: previously accepted implementation outside phase is traced but not reopened — one fresh phase review only — cost is no renewed approval of old deferred findings.

13. Final: Ruling: whole DEV16/17 and release remain open — local point evidence is bounded — cost is final manual/cross-module acceptance still independent.

14. Ruling: auxiliary lock refuses all pre-existing SQLite companions and uses an in-memory rollback journal for its never-committed nonce — prevents SQLite deleting unowned sidecars while abrupt exit still kernel-releases — cost is ambiguous old companions require manual review rather than automatic repair; no product version with this advisory lock has shipped.

15. Ruling: archive performs full source and destination hash verification immediately before explicit release, reusing verified members on retry — prevents tested postpublication data loss and lowspace deadlock — cost is additional streaming read I/O, no guarantee against a separate privileged actor modifying files between indivisible filesystem calls.

16. Ruling: Task5 completion command validates final documentation, referring to the separately completed full post-fix source check and10Python tests — only evidence/guide metadata changes afterward, so repeating the entire code suite adds no new code evidence — cost is any subsequent code change requires a new relevant gate.


## Deferred minors

1. Final: minor (deferred): interrupted removal after active cipher unlink leaves residual active report and catalogue warning; verified archive remains retained.

2. Final: minor (deferred): ready-copy selection carries folder not displayed generation, so externally replacing a valid recovered child during chooser may open another validated inactive copy.

3. Final: minor (deferred): point rows lack stable identifier/schema; warning visibility portion overlaps I3 and is required there, distinguishing-row polish remains deferred.


## 试用基准及手动边界

用户希望尽快使用迭代，另产出独立预构建快照 `0.1.0-preview.20261207`，源码固定d1679b5，后续开发不覆盖。使用本机现有固定Node26.13.1和独立试用数据目录；复制运行时在当前环境写入EPERM，保留失败记录并从快照移除，不计软件RED或干净机通过。固定现有运行时从快照实际加载页面，临时数据中验证项目创建/显示/关闭重开持久化5项通过，证据 `experiments/dev-17/evidence/preview-smoke.json`。操作见 `docs/2026-12-07-preview-baseline.md`。这不是安装器、自动更新、签名或分发验收。

真实provider联合、安装/升级/卸载/干净机、实际原生窗口交互与生产灾备继续 `not_run/user_manual_review`。局部接收不关闭整票DEV16/17或发布；不据票数/测试数换算完成率。下一步迭代可由用户试用反馈和其余已复现代码问题推动，审批异常恢复仍待后续阶段核对。

归档前最终完成记录：`Task 5: complete (commits a5a70ba..e5f26ce, tests: npm run docs:check → })`。最终证据/操作说明文档构建和校验通过 `tmp/upgrade-points-final-docs-{build,check}.log`；保留授权开发分支，不重开merge/push菜单。
