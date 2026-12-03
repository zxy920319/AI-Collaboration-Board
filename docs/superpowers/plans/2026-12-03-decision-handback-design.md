# DEV-25 决定保存与可靠交回设计

授权：用户持续要求自主开发；不再重复询问方案。开发者选择沿用本地 SQLite、固定 Codex 0.172.0 和显式 owner 操作；尚无真实登录/投递证据的部分保留 not_run。

目的：用户仅保存决定，或明确交回同一个原 session。任何路径均不改变任务归属、execution、assignment epoch、进度或完成状态。

方案比较：仅靠浏览器草稿无法恢复服务崩溃；自动重发 unknown 无 provider 幂等保证，会重复运行。采用不可变决定 + SQLite durable outbox + 只读原生对账；只有已证明未 dispatch 的记录允许显式再次尝试。该方案延续 DEV-24 的 fail-closed 边界。

保存时捕获不可变版本（同任务顺序编号）、epoch、task version、snapshot/hash、原 thread/目录和 pending questions 摘要哈希。请求可带 snapshot_id，前端必须带当前 snapshot；旧客户端省略时服务端捕获当前内容并持久化。仅保存可 session=null；交回必须与原 owner session、thread、目录及当前上下文完全匹配。新决定不会删除旧记录；旧记录仍可复制，但只允许最新决定交回。

先持久化 effect，再执行 native RPC，dispatch 前再次核对所有绑定。稳定 handback ID 放进发送消息结构及 clientUserMessageId（start）；它是关联证据，不声称 provider 去重。发送后断线/崩溃为 unknown；原 key replay 不产生第二帧。显式 reconcile 只读取 managed thread 原始历史，以确切 clientId 或完整消息中 handback ID + exact payload hash 匹配；无记录不能推断未发送。原始 provider receipt 可恢复本地 accepted。approval/user_input 继续使用原请求响应路径，绝不把决定当作审批回答。

failed 表示已知未 dispatch，可显式重试原 key/原内容；saved 的在途 worker 不允许自动抢占。服务重启将 saved（从未进入 dispatch）终结为 failed，sending 转 unknown。所有回调落盘使用当前 attempt UUID 比较，旧 worker 无权 dispatch 或覆盖新结果。unknown reconcile 未找到只能保留 unknown + 复制恢复。

界面：任务对话侧栏增加决定编辑区、“仅保存决定”、“保存并交回原 session”、历史、送达状态、“只读对账”、“显式重试未发送”、“复制恢复”。原生草稿保留 exact text / 原 key / 请求绑定；并发变化保留草稿且显式重读，绝不悄悄把旧决定改投新 thread。accepted 文案仅说接收，不宣称理解或完成。普通本地刷新无模型调用。

验收：API 故障测试覆盖落盘先于 RPC、保存不发送、版本/epoch/context/question/thread/目录变化、响应丢失、重启、跨会话和旧 key、防重复；实际浏览器覆盖持久草稿、并发与恢复、390px。原生实测依赖用户完成独立登录；不得借用桌面认证。迁移23新增表与触发器，1–22冻结，失败必须事务回滚可重试。DEV21 干净机跳过不改写为通过。
