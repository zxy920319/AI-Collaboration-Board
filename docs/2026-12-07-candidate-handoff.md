# Windows x64 候选复核

当前候选：`dist/packages/AI-Collaboration-Board-0.1.0-candidate-20261207-4dbd65f6-win-x64.zip`，281611527字节，SHA256 `4263099145196faf99bfd68f7030dae7f7420898d1d77615411bc645194e9004`。清单SHA256 `8aac468519cc1d44e747223961499b5b9542be9a1c2b56357c5d08e65328a87e`。未签名；基于924f4c7加明确记录的未提交工作区。3079个分发文件、382个源码快照及ZIP CRC已验证。SOURCE.md/source-snapshot保留构建时精确字节；构建后的接收记录另行保存。

[中文用户指南](windows-user-guide.zh-CN.md)和[English guide](windows-user-guide.en.md)随包提供。最后修复独立ZIP中指向仓库验收记录的失效链接；两个指南的内部语言链接均实际存在。与4f6008a4相比，仅指南、验收文档及其源码/开发审计fixture共13个文件改变，全部程序、安装器、依赖和资产逐字节相同，证明在final-distribution-verification-2026-12-07.json。

385 API/143 Web/33 Desktop与类型/构建/139操作/298schema文档契约通过，日志sqlite-mapping-check-2026-12-07.log。指南修正之后没有重跑并虚增该全量结果；运行程序字节同一性已经核对。最终ZIP对应目录已经实际安装到新的本机隔离位置，安装后3079文件逐一校验，使用安装后的随包Node完成6项真实浏览器检查，含unknown回复、焦点、折叠错误、复选提示及重开持久化。报告received-final-installation-2026-12-07.json及received-final-smoke/candidate-smoke.json。

同程序4f6008a4完整候选在本机隔离目录完成8项安装生命周期：原项目与第一票、运行中拒绝升级、缺失payload拒绝切换、实际升级、校验回退、卸载保数据、重装同票、专用数据清理。新测试曾有cwd相对scratch路径错误，已修正为测试文件相对仓库路径，保留初次失败及后续完整通过日志。产品没有放松目录保护。

同程序4f6008a4在独立Windows11 Enterprise Evaluation26300、4vCPU/8GiB、NVMe支持的虚拟磁盘中，以非管理员ACBOwner运行：无系统Node/Docker/PostgreSQL，正常默认用户目录安装、随包Node、原生Codex0.172.0初始化与隔离证明、重开、保数据卸载/重装均pass。原始第一票project/ticket ID保留，created_new=false，不伪称重复创建。主机真实provider验收不等于guest账号已登录；guest仅验证auth_required，未复制账号凭据。

相同10项目/10万票/2万分类/120040事件、5授权身份/2窗口：项目导航首屏1435ms，第二窗口1327ms；总读p9538ms、写25ms、并发读100ms/写122ms；8次中文检索p95487ms（首次487ms，后续11–12ms）。这些是本次样本，不是所有机器的延迟保证。原生冷启动含浏览器仍10863ms（服务6353ms、浏览器及首页4510ms），native_cold_home_met=false，保留差距。证据sqlite-mapped-clean-scale-2026-12-07.json；不由总p95宣称所有性能目标通过。

SQLite每受管连接映射上限1GiB，64MiB搜索文本预算不变；WAL/FULL、完整schema/checksum/integrity/foreign-key/图校验及原件保护继续执行。新测试验证WAL提交/回滚可见性、readonly拒写、原文件字节不变及关闭后释放映射；完整恢复的旧凭据字节清理仍通过。独立复核未发现新问题。不支持mmap的真实编译版本、物理磁盘脱离及映射I/O故障未测试，已在计划及审查记录明确保留。

最终ZIP的最后一次独立VM复核保持not_run。用户选择先本机试用后，已取消继续VM复核；延迟启动的助手已处理关机命令，并于2026-12-07 17:45:02 UTC报告stopped。当前无需处理UAC。新包本机安装/浏览器已通过，程序与成功VM候选逐字节一致；旧成功VM原始报告继续保留，不把它改写为新ZIP已重新安装。

真实Codex0.172.0在独立产品目录完成授权、绑定、发送、原thread续接、审批、问答、busy steer、双writer拒绝、native崩溃重连与真实效果后的受控回执丢失只读对账。不重复原生写出、不自动标Done；受控丢回执不称为现场物理断网。DEV04/13/25已按职责接收，加上DEV19/20文档接收，共5张done、27张in_progress。

物理双击、真实下载安全提示、原生选择器、外部辅助技术、公开官网、生产签名及最终用户试跑分别未接收。真实远端仓库和MIT可达，main为924f4c7、Releases为空、homepage/Pages未配置；dirty候选尚未公开。用户已选择本机未签名试用，公开预览及正式签名发布暂不推进。没有提交、推送、发布或发送外部消息。

本机试用已安装到当前用户默认程序目录`C:\Users\zxy92\AppData\Local\Programs\AI-Collaboration-Board`，独立业务数据目录为`C:\Users\zxy92\AppData\Local\AI-Collaboration-Board\data`；安装前两者不存在。最终清单8aac468519cc已核对。2026-12-07 17:48:40 UTC通过当前用户Interactive/Limited任务启动，桌面Session1的安装后Node服务及Edge进程已观察到；不据此声称用户已完成手动试用。未向真实试用目录写入验收夹具或复制测试登录凭据。入口为安装根目录Launch.cmd。证据local-trial-installation-2026-12-07.json，启动原始状态tmp/local-trial-launch-state.json。

Install.cmd按用户安装；Launch.cmd重开；Rollback.cmd校验并选择上一程序版本；Uninstall.cmd默认保留业务数据与位置配置。显式数据清理另行确认，同级浏览器缓存保留。程序回退不是数据库降级。默认数据独立于旧Preview目录，旧数据不自动搬迁或删除。

补充：独立文档审计10项回归发现3处旧138/296数量常量；已先RED再更新为当前139/298，并让负向summary变更继续实际生效。真实归档内的源码快照以python -B运行同10项测试也通过，日志packaged-contract-audit-final-2026-12-07.log。此后冻结分发源，只更新包外接收记录，避免把后续记录冒充构建时源码。
