# DEV-11 人工验收、合并和部署确认

**0.13适用边界：** 本票保留为0.9实施草案，不是当前MVP可直接执行票。AI规划写权限/session认领、嵌套卡/父收口、四栏/Retro及手动复盘须由DEV-19/20按[当前产品原件](../15-collaboration-mvp.md)补齐严格契约并重排；以下旧人工指派/状态/权限描述不能覆盖新产品要求。

状态：draft，等待新项目确认后标ready-for-agent。类型：code。完成门槛：work_completed；整合与部署另记。

## 目标和范围

实现agent历史成果自报、owner确认、merged门槛、审核拒绝并重开、不同成果不继承确认。

负责模块：delivery / confirmations / web-badges。

## 输入、输出和依赖

输入：Execution、Completion与result_commit。输出：delivery-reports、confirmations及来源明确的状态投影。

前置：[DEV-10](dev-10.md)。

需求：FR-036, FR-037。全局权限、ETag、幂等、epoch、context、归档和恢复规则始终适用，不以此处简写为豁免。

## 执行步骤

1. 读取本票及相关Spec/契约，核对获授权的新项目目录和分支，保留其他任务成果。
2. 测试agent不能confirmed；旧execution报告不改当前徽标；merged确认必须匹配commit；reject+reopen同事务。
3. 运行本票领域测试、真实数据库集成或HTTP/页面检查；具体命令采用DEV-01建立的测试入口，不能声称不存在的命令已运行。
4. 检查与最新集成分支的兼容，提交可定位commit、接口变化和测试证据，确认当前验收版本后更新任务。

## 验收

- [ ] AT-019：按[验收矩阵](../08-acceptance.md)记录实际输入、预期与证据。
- [ ] AT-020：按[验收矩阵](../08-acceptance.md)记录实际输入、预期与证据。

## 边界和失败处理

第一期不访问远程仓库/HA验证真实性。

测试失败保留复现输入，不能降低强制验收来标Done。共享contracts/迁移/状态服务发生并行修改时先比较与协调，不覆盖旧版本。遇部署或外部系统操作需求，按该环境单独授权和保护规则处理。

## 交付与交接

交付源码commit、changed_paths、接口/迁移说明、每项测试命令与观察结果、未验证项、未合并/未部署状态和后续依赖者取得成果的方式。回退优先修正本票代码，不以旧全局快照覆盖其他任务或外部数据。
