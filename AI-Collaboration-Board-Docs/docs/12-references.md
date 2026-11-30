# 技术参考与引用边界

查阅日期：2026-11-29。以下为设计原语参考，不用于声称本软件已实现，也不用于推算开发时间或token费用。

- [Git worktree 官方文档](https://git-scm.com/docs/git-worktree)：多个工作树可关联同一仓库；本包据此区分Git工作树、项目工作目录与产品Workspace。
- [PostgreSQL 显式锁官方文档](https://www.postgresql.org/docs/current/explicit-locking.html)：行级锁与事务用于协调并发数据库操作；本包的具体锁顺序和业务约束是设计决定。
- [MDN If-Match](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/If-Match)：条件请求可避免覆盖已变化的表示；本包指定旧ETag返回412、缺失写前提返回428。
- [Fastify Validation and Serialization 官方文档](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/)：请求/响应schema校验与序列化；schema由开发者维护，不能信任任意用户提供schema。

本包不依赖某个商业看板工具当前收费政策，不比较套餐价格。技术版本、平台兼容、密码学库与部署依赖应在实际开工时核对官方维护状态，并进入版本锁定记录。

全文中的角色权限、流程、上限、性能目标、token期限、恢复目标和完成门槛均为本设计的默认要求，不是引用来源提供的产品事实。

- [Open Source Initiative：MIT原文](https://opensource.org/license/mit)：发布所选许可证的权利与声明要求以原文为准，版权署名及第三方范围须另行落实。
