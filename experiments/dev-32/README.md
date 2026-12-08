# Windows x64 分发候选

运行 `node apps/desktop/packaging/build.mjs <官方解压Node目录>`，构建器会先构建应用，再打包生产依赖。要求官方目录含node.exe和LICENSE，且为Windows x64 Node24/26。当前官方Node26.13.1 ZIP的SHA256为e2edda75bfb089654705cf65a13b58933bfd5f57148e8ebda916f58a2474f1f7。

Install.cmd按用户安装并打开，Launch.cmd重开，Rollback.cmd校验并选择上一程序版本，Uninstall.cmd默认保留业务数据，Uninstall-And-Delete-Data.cmd另行确认删除所选受管业务数据。Start.cmd直接运行解压候选。程序回退保留当前数据库，不意味着数据库降级。候选未签名。

DEPENDENCIES.json列生产依赖，package-manifest.json记录源码、锁文件与分发文件校验。source-snapshot保留源码及规范的精确字节，SOURCE.md说明如何基于记录的commit重建。

`node --test apps/desktop/test/packaging.test.mjs`为临时假payload的管理回归；`verify-candidate.mjs <目录>`为实际浏览器检查；`verify-installed-lifecycle.mjs <旧候选> <新候选>`使用完整真实文件、安装后的随包Node、独立验收数据，覆盖运行中拒绝升级、失败保持版本、升级、回退、保留数据卸载/重装和显式清理。结果见evidence目录。此前随包Node的EPERM已被后续真实安装运行证据取代。

真实provider验收见experiments/dev-24及dev-25。独立Windows评估VM验收由verify-clean-guest.ps1执行；没有对应成功报告前不计为通过。最终包身份及限制见docs/2026-12-07-candidate-handoff.md。


2026-12-07后续候选39d1d685：383 API/143 Web/33 Desktop；实际干净VM标准用户安装与重开、保数据卸载/重装通过，8项本机隔离升级/回退/清理通过。中英指南已随包。新增ticket-outline与可见摘要补载，最终审查的翻页竞争经实际浏览器RED/GREEN修复。性能1571ms项目首屏/总读p9554ms，但冷启动17248ms、第二窗口3681ms、首次中文检索1780ms仍保留差距，后续细分复测与旧失败基线各自保存。包身份、原始结果和范围见outline-reviewed-*及候选复核文档。不能由总p95宣称所有入口达标。


最终guide修正候选dbd1d389（SHA9933715f3f33f5006a01fd84f02fbf43dd6d50dd42f700bfd47a0d9f874992d7）仅修改两份指南及源码副本。与4f6008a4所有可执行/安装器/依赖/资产字节相同，当前本机新位置安装后3079文件与6浏览器检查pass。4f程序已实际干净VM与host8生命周期pass；参考VM两窗口1435/1327ms、首次中文检索487ms，总读p9538ms/写25ms，冷启动10863ms仍留差距。385/143/33完整门禁通过。最终ZIP重跑VM正在等待当前Windows RunAs/UAC确认，原VM已正常关闭；该ZIP自身VM复核不提前计pass。source/driver/manifest及错误基线见各带标签的原始报告。公开交付目标待用户选择。
