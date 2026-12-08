# AICOLLABORATION-003 CLI 任务执行闭环

公开 CLI 跨独立进程完成 general 票 context、claim、重新读取 context、start、progress 和 complete。结果持久化到 profile 的 DPAPI 状态文件，完成记录、会话归属及未合并状态通过真实本机 API 回读验证。code 票缺完整报告被拒绝，提供仓库身份、基线、分支、dirty 与依赖检查后启动成功。

认领与启动沿用 Ticket 强 ETag、UUID 幂等键、snapshot 和 epoch；progress 免 If-Match。CLI 拒绝文件覆盖协议字段。父令牌业务写及缺 Origin 请求得到 403。状态读取和写入在 profile 锁内，登录重置通过凭据摘要隔离旧状态。

公开 CLI 测试 2 项通过。类型检查、CLI 构建和 API execution/session 回归为本票验证门槛。恢复、阻塞和未知送达处理由下一张子票交付。
