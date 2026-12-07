# DEV-17 本地安全整合验证

日期2026-12-06。状态：本地运行验证已开始，尚未关闭整票或发布门槛。设计及计划见仓库根`docs/superpowers/plans/2026-12-06-history-sync-integration{,-design}.md`。

## 实际取得的证据

历史同步原路由在无/非法幂等键时仍200，原键重试会重新读取并改变结果：4项HTTP失败已实际复现。修复仅增加现有idempotency表的成功收据与同键等待者协调，不增加模型输入、审批回复、迁移或路由/DTO。原键成功结果在当前权限允许时重放，失败不写成功收据，等待RPC不持SQLite事务。

当前15项history命令场景通过，包含真实文件数据库关闭重开后无provider进程的收据重放、项目/session/目录/owner撤权、等待中撤权、单独等待者cookie被撤销、断线缓存和失败重试。8文件50项针对性整合通过；日志`tmp/dev17-local-integration-targeted.log`，命令和逐项结果见[evidence/local-integration.json](evidence/local-integration.json)。

GAP20-HISTORY-KEY本地运行已补，独立复核已完成，一次实质修复15项通过，最终完整回归已接收。前阶段文档记录保持其当时观察，不改写历史失败。本报告不勾选验收矩阵；下表pass只指所列本地子场景。

## DEV-17逐项输入、预期、观察与边界

所有输入由独立临时SQLite/受控transport构造；文件路径均相对仓库根。完整AT的acceptance_result仍not_run，未作整项裁定。

| AT | 本地预期/观察 | 实际子场景结果 | 仍需取得的证据 |
|---|---|---|---|
| AT-001 | 未授权/撤销与跨项目拒绝；当前本地HTTP授权负例通过 | pass（仅自动化子场景） | 全路径联合授权矩阵仍需独立汇总 |
| AT-008 | 并发依赖边不形成环；并发边与自依赖原子约束有现有测试 | pass（仅自动化子场景） | 本阶段完整回归已通过；尚未作整项验收裁定 |
| AT-013 | 20次竞争start只有一个active，同键原执行；真实HTTP/SQLite的20竞争启动测试通过 | pass（仅自动化子场景） | 仍需逐结果冲突口径与跨模块整体验收汇总 |
| AT-016 | handoff递增epoch并拒绝旧作者继续写；交接生命周期有现有测试 | pass（仅自动化子场景） | 完整回归已通过；仍需真实provider停止/继续联合证据 |
| AT-017 | 晚失败全部回滚，原键无重复成果；完成/收口故障注入有现有测试 | pass（仅自动化子场景） | 完整回归已通过；仍需实际断线故障联合接收 |
| AT-021 | 发布hash确定，旧ack/context拒绝；原件与Unicode签名已有现有测试 | pass（仅自动化子场景） | 完整回归已通过；仍需实际工具遵从不由hash测试推断 |
| AT-022 | 两目录同仓库身份核对及成果获取；逻辑workspace和仓库身份检查有测试 | pass（仅自动化子场景） | 真实两目录协作与获取对方commit尚未在本阶段执行 |
| AT-023 | 共享filesystem标签互斥、stop释放、超时不释放；SQLite业务claim互斥负例通过 | pass（仅自动化子场景） | 实际OS目录/真实provider单写者需独立联合验收 |
| AT-028 | 旧ETag冲突、拖动失败保持草稿和真实状态；原子重排/回滚有现有测试及先前窗口证据 | pass（仅自动化子场景） | 完整回归已通过；仍需最终多窗口故障试跑 |
| AT-030 | 当前权限先于重放，token明文一次；token轮换/撤销及历史收据当前授权通过 | pass（仅自动化子场景） | 完整凭据生命周期与恢复后重新签发联合汇总 |
| AT-032 | 严格导出/恢复、引用hash、inactive及无秘密；前阶段已独立接受本地逻辑恢复 | pass（仅自动化子场景） | 完整回归已通过；真实环境及用户安装恢复仍独立 |
| AT-033 | 隔离副本/缺秘密/不兼容拒绝且不自动继续；前阶段一致备份和升级保护有故障注入证据 | pass（仅自动化子场景） | 完整回归已通过；实际生产灾备与安装升级仍not_run |
| AT-034 | 正文不执行脚本/SQL或任意URL抓取；已有文本转义、资料元数据和有限图片测试 | pass（仅自动化子场景） | 完整回归已通过；跨入口安全正文审阅仍需汇总 |
| AT-035 | 限流/过大/DB不可用明确错误、目标规模性能实测；现有429/503及context限额负例 | pass（仅自动化子场景） | 目标硬件/规模性能本阶段not_run，单测不证明性能目标 |
| AT-046 | ID/列表/活动/context/cache/cursor/幂等按授权隔离；当前token及历史收据权限子场景通过 | pass（仅自动化子场景） | 完整回归已通过；仍需全路径隔离检查汇总 |
| AT-051 | 本地安全生命周期/目录/备份真实验证；回环来源和历史命令授权子场景通过 | pass（仅自动化子场景） | 实际安装生命周期与生产备份/恢复仍not_run |
| AT-079 | 来源/目录越权拒绝，长期秘密不泄露；当前Host/Origin及历史缓存/等待者撤权子场景通过 | pass（仅自动化子场景） | 完整回归已通过；所有浏览器/日志/安装环境秘密审阅待汇总 |
| AT-080 | 契约/构建/实际adapter证据不混用；DEV19/20已接收，严格docs gate及实际scope记录明确 | pass（仅自动化子场景） | 真实provider单写者/审批/续接门槛保持not_run |

源文件逐项关联在JSON中。现已实际执行完整`npm run check`，338 API/125 web/18 desktop及类型/构建/文档通过；另10组契约审计测试通过。日志`tmp/dev17-review-full-check.log`、`tmp/dev17-review-contract-tests.log`。表中pass仅对应所列自动化子场景，不包含性能基准、真实目录/provider、安装/灾备或整项AT裁定。

## 复现及后续

从仓库根执行JSON中targeted.command；完整门槛`npm run check`，另执行10组Python审计测试。测试只用项目自有临时目录/store和受控RPC，不登录或调用真实模型，不触及用户仓库或系统配置。

下一步独立复核本阶段及一次必要实质修复，然后继续DEV17真实环境与DEV32安装/升级/许可证，最后DEV18用户试跑。干净Windows此前跳过仍not_run；真实Codex/两目录、实际故障与安装不因本地回归通过自动完成。

## 用户手动复核（2026-12-06）

用户已明确移交真实provider联合验收、安装及干净机验证，Agent后续不执行这些场景、不再反复要求登录。各项保留not_run/user_manual_review，不计pass。代码修复、受控自动化、必要构建产物与操作说明继续开发。完整边界见仓库根`docs/2026-12-06-manual-verification-handoff.md`。

## 一次独立审查修复

范围`0111b1b..aef588b`，同一fresh reviewer因用户插入问题中断后续接，不是二次审查。Critical0、Important3、Minor1。三项实际失败见`tmp/dev17-review-fixes-red.log`（15项中3失败），修复后`tmp/dev17-review-fixes-green.log`15/15通过：等待者在成功/失败后均按自身cookie校验，仅原调用者失权时有效等待者可安全重读；SQL收据错误返回503/retryable并保留原键恢复。并发测试使用明确receipt lookup屏障，改body冲突在原read释放前收到。AT079/080来源字段的次要追踪问题保留在归档，不据此宣称完整AT通过。

最终修复后`npm run check`实际341 API/125 web/18 desktop、类型/构建/文档全部通过，日志`tmp/dev17-review-final-full-check.log`。GAP20-HISTORY-KEY本地运行差异接收，整票DEV17和用户人工复核不由此关闭。裁决、保留1项minor和完整证据范围见仓库根`docs/implementation-records/2026-12-06-history-sync-integration.md`。

## 代码可靠性修复候选（2026-12-06）

新阶段计划在仓库根`docs/superpowers/plans/2026-12-06-review-reliability-fixes.md`，独立审查仍待执行。真实加密schema1/26历史备份先通过原版本冻结schema/hash/checksum验证，再迁移隔离副本；原归档/源DB逐字节不变、旧权限inactive。28项历史/当前备份、篡改与升级保护测试通过。草稿失败不再永久污染全局flush，显式重试保留原key/value，持续失败仍拒绝不安全离开；6项专项及130web通过。

构建顺序改为type→build→test→docs。`node experiments/dev-17/verify-clean-source.mjs prebuild-probe 671a4a3 network`在无dist的旧源码副本实际复现桌面编译依赖缺失；首次离线缓存缺失单独保留，不把依赖下载失败算成代码RED。`node experiments/dev-17/verify-clean-source.mjs full 8624514`从另一个无dist源码副本离线按锁文件安装开发依赖后，完整`npm run check`345 API/130 web/18 desktop、类型/构建/文档全部通过。该验证是开发构建，不是用户安装/干净机验收。报告见[evidence/reliability-fixes.json](evidence/reliability-fixes.json)、[干净源码结果](evidence/clean-source-full.json)。源副本及日志保留在报告指定的项目tmp内，原工作区dist未删除/移动。

升级恢复点上限的管理入口及私有点恢复仍是后续工作，没有自动删备份来绕过。用户提供的审计原文不改写；provider联合及安装/干净机由用户手动复核，not_run不变。

### 可靠性阶段独立审查修复

一次fresh只读审查范围`825798d..7b61f4e`，Critical0/Important1/Minor4。实质问题是flush仅等待调用瞬间的写入，期间新编辑可能未保存就放行。三项屏障负例（per-key替换、global同key替换、global新增key）RED→GREEN，日志`tmp/reliability-review-drafts-{red,green}.log`；现9项draft及133web通过。flush持续跟随相关最新写入，当前失败仍拒绝，已被替代的旧结果不能冒充最新保存。四项次要追踪/工具/提前拒绝问题保留在归档，不再次派审。修复后全新源码完整回归已接收。

本阶段最终：无dist的新源码`a3f953d`经锁文件离线npmci禁脚本和完整check，345 API/133 web/18 desktop、类型/构建/文档全部通过。日志`tmp/clean-source-dN5Cxh/full-check.log`，归档见仓库根`docs/implementation-records/2026-12-06-review-reliability-fixes.md`。保留4项次要问题、升级点后续工作及人工验收边界，不宣称完整软件票或发布完成。


## 独立本地试用基准（2026-12-07）

修复源码`d1679b5`完整370 API/133 web/31 desktop、类型/构建/文档及10Python审计通过。独立预构建快照`0.1.0-preview.20261207`使用本机已安装Node26.13.1和独立试用数据目录；实际快照在自有临时数据/浏览器资料上验证启动、构建页面、项目写入/显示、关闭重开保留5项通过。复制运行时在当前环境写入EPERM，未将它宣称可用或作为分发证明；入口改用本机已安装固定运行时，无需npm构建或安装。证据[evidence/preview-smoke.json](evidence/preview-smoke.json)、截图[evidence/preview-projects.png](evidence/preview-projects.png)，操作见仓库根`docs/2026-12-07-preview-baseline.md`。真实provider/安装/干净机仍由用户手动复核。用户审计原文未改动。
