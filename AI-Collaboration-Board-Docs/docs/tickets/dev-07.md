# DEV-07 精简context、快照与版本失效

**0.13适用边界：** 本票保留为0.9实施草案，不是当前MVP可直接执行票。AI规划写权限/session认领、嵌套卡/父收口、四栏/Retro及手动复盘须由DEV-19/20按[当前产品原件](../15-collaboration-mvp.md)补齐严格契约并重排；以下旧人工指派/状态/权限描述不能覆盖新产品要求。

状态：draft，等待新项目确认后标ready-for-agent。类型：code。完成门槛：work_completed；整合与部署另记。

## 目标和范围

实现当前要求聚合、确定签名、快照复用、条件读取、超限阻止与有效性判断。

负责模块：context / contracts。

## 输入、输出和依赖

输入：Ticket、SpecRevision、InstructionRevision、依赖完成引用和仓库配置。输出：ContextService.build/verifyCurrent；context ETag与X-Ticket-ETag。

前置：[DEV-05](dev-05.md), [DEV-06](dev-06.md)。

需求：FR-040, FR-041, FR-042, FR-043。全局权限、ETag、幂等、epoch、context、归档和恢复规则始终适用，不以此处简写为豁免。

## 执行步骤

1. 读取本票及相关Spec/契约，核对获授权的新项目目录和分支，保留其他任务成果。
2. 使用sample-context跨语言hash；定义/指令/依赖改变使签名失效；progress不影响语义签名；512KiB超限不截断。
3. 运行本票领域测试、真实数据库集成或HTTP/页面检查；具体命令采用DEV-01建立的测试入口，不能声称不存在的命令已运行。
4. 检查与最新集成分支的兼容，提交可定位commit、接口变化和测试证据，确认当前验收版本后更新任务。

## 验收

- [ ] AT-011：按[验收矩阵](../08-acceptance.md)记录实际输入、预期与证据。
- [ ] AT-021：按[验收矩阵](../08-acceptance.md)记录实际输入、预期与证据。
- [ ] AT-024：按[验收矩阵](../08-acceptance.md)记录实际输入、预期与证据。

## 边界和失败处理

不读取整个项目正文，不将context ETag用作ticket写标签。

测试失败保留复现输入，不能降低强制验收来标Done。共享contracts/迁移/状态服务发生并行修改时先比较与协调，不覆盖旧版本。遇部署或外部系统操作需求，按该环境单独授权和保护规则处理。

## 交付与交接

交付源码commit、changed_paths、接口/迁移说明、每项测试命令与观察结果、未验证项、未合并/未部署状态和后续依赖者取得成果的方式。回退优先修正本票代码，不以旧全局快照覆盖其他任务或外部数据。
