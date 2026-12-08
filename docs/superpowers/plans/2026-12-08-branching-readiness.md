# 待办简化与分层分支实施计划

> For agentic workers: use executing-plans to implement task by task; user authorized autonomous execution and routine choices.

**Goal:** 标题即可记录待办，本地讨论同步为 SSOT，代码成果验收且合入分层目标后才完成。
**Architecture:** 沿用 Fastify/SQLite 命令事务、ETag、幂等键、执行快照及目录授权。分支服务集中解析目标和验证真实 Git 证据，界面和 CLI 调用同一 API。
**Tech Stack:** Node 24/26、TypeScript、Fastify、SQLite、原生 Web、Git。
**Spec:** Witchup Spec 78aa1166-4aee-4572-a9ca-ce6a027aa845 v1；来源 AICOLLABORATION-014 v4。

## Global Constraints
- Witchup 是要求 SSOT；扩票、改变验收先征得用户同意；用户已授权本规格实施。
- 默认指南位于根级，项目正文与发布版本独立。
- 同目标串行，默认 merge commit，遵循仓库门禁，不强推、不自动部署、不扩大凭据权限。
- 合并证据绑定执行时固定目标，保留历史；PR 由操作 AI 主动同步，无后台监听。

## Review Focus
- 空内容的待办在迁移、拆分、恢复、认领及界面中一致；纯空格不满足 start。
- 分支目标前移、远端未推送和并发验证不能伪造完成。
- 目标变更不重写历史，子项目合并目标与叶子不同。
- 已撤销成果重开并使祖先/依赖失效，不自动撤销其他代码。
- 不可把权限或审查字符串当作真实 Git 合并事实；失败保存和重试保持幂等。

## Tasks
### 01 / AICOLLABORATION-025：统一待办与执行前完整性检查
- [ ] HTTP 测试先验证仅标题直接 todo、编辑、认领、start 返回全部缺项。
- [ ] 调整 hierarchy/executions、追加迁移、import-graph/import-apply、board-view/hierarchy/locale。
- [ ] 验证迁移/恢复/拆分及 Web 状态与排序，再提交。
### 02 / AICOLLABORATION-026：默认使用指令与 API/CLI 同步（无阻塞）
- [ ] 测试根指南读取、独立项目指令及 CLI 对账更新。
- [ ] 增加默认指南协议和 CLI 规划命令，复用事务与版本冲突，补双语界面。
- [ ] HTTP/CLI/Web 回归后提交。
### 03 / AICOLLABORATION-027：分层目标与执行快照（阻塞：025）
- [ ] 真实 HTTP 验证 main/dev.new-logo/叶子目标、独立分支与工作目录、目标快照。
- [ ] 新增 branches 服务，扩展公开契约和编辑器；保留旧快照兼容及恢复。
- [ ] 上下文、目标变更和恢复测试后提交。
### 04：合并证据与同目标串行（阻塞：027）
- [ ] 临时 Git/bare remote 测试失败证据、目标前移、lease 与远端未推送。
- [ ] 使用已授权目录核对 Git 实际提交关系，新增集成准备/验证 API 和 CLI/UI。
- [ ] 绑定不可变证据，强制代码完成门槛，回归后提交。
### 05：PR 成果回写、子项目收口、撤销重开（阻塞：026、04）
- [ ] HTTP 验证成果追加、父级整体验收/合并和撤销失效。
- [ ] 扩展成果接口、父卡收口、CLI/UI；补文档和契约。
- [ ] 完整 npm run check、真实端到端 Git 场景、可用界面检查。
- [ ] 提交、PR、合并到 main，并将实际证据回写 Witchup；未满足不冒充 Done。
