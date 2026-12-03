# 技术参考与引用边界

查阅日期：2026-11-29。以下为设计原语参考，不用于声称本软件已实现，也不用于推算开发时间或token费用。

- [Git worktree 官方文档](https://git-scm.com/docs/git-worktree)：多个工作树可关联同一仓库；本包据此区分Git工作树、项目工作目录与产品Workspace。
- [PostgreSQL 显式锁官方文档](https://www.postgresql.org/docs/current/explicit-locking.html)：行级锁与事务用于协调并发数据库操作；本包的具体锁顺序和业务约束是设计决定。
- [MDN If-Match](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/If-Match)：条件请求可避免覆盖已变化的表示；本包指定旧ETag返回412、缺失写前提返回428。
- [Fastify Validation and Serialization 官方文档](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/)：请求/响应schema校验与序列化；schema由开发者维护，不能信任任意用户提供schema。

本包不依赖某个商业看板工具当前收费政策，不比较套餐价格。技术版本、平台兼容、密码学库与部署依赖应在实际开工时核对官方维护状态，并进入版本锁定记录。

全文中的角色权限、流程、上限、性能目标、token期限、恢复目标和完成门槛均为本设计的默认要求，不是引用来源提供的产品事实。

- [Open Source Initiative：MIT原文](https://opensource.org/license/mit)：发布所选许可证的权利与声明要求以原文为准，版权署名及第三方范围须另行落实。

## 2026-12-01 本地会话设计核查来源

以下主线来自本仓库本地会话设计记录中的官方接口核查；是能力依据，不代表本产品已接通。

- [Codex App Server](https://learn.chatgpt.com/docs/app-server)：嵌入产品的历史、审批、thread/resume、turn/start、turn/steer与事件；实际适配器需锁定协议版本并验证。
- [App Server Approvals](https://learn.chatgpt.com/docs/app-server#approvals)：审批响应对应request ID，不可用普通文本替代。
- [Codex SDK](https://learn.chatgpt.com/docs/codex-sdk)：编程接口，不是可直接嵌入的聊天UI，也不证明可接管Desktop任意thread。
- [OpenHands 当前本地安装](https://docs.openhands.dev/openhands/usage/agent-canvas/setup)：只参考本地入口+服务与数据外置体验，不采用已deprecated旧GUI命令或全部执行架构。
- [SQLite 官方事务](https://www.sqlite.org/lang_transaction.html)、[在线备份](https://www.sqlite.org/backup.html)：SQLite实现须按其事务/备份语义验证，不照抄PostgreSQL行锁或只复制活跃WAL数据库主文件。

安装器双击主路径、SQLite工程默认、三列投影、保留原session交回、凭据排除和恢复停用为本产品决定；具体OS签名/更新与外部thread单写者兼容须有界spike验证。未经验证的指定Desktop聊天deeplink不在承诺能力中。
