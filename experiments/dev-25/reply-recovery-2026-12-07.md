# 审批与回答发送异常恢复

日期 2026-12-07。基于 main 924f4c7 的工作区改动。对应 DEV-25 / AT-071 的发送故障与重启恢复验收项。

受控连接在真实回复路由消费 pending 请求之后，从 transport.reply 抛出 PROVIDER_DISCONNECTED。SQLite 使用文件数据库。没有使用真实 provider。

| 验收场景 | 输入与预期 | 实际观察 | 结果 |
| --- | --- | --- | --- |
| 审批写出失败 | approve_once，写出异常，保留原决定 | 原请求退出 pending，effect 为 unknown，历史查询返回原决定 | pass |
| 问答写出失败 | answer，原文 Keep original <text> | unknown，重开后原问答值完整保留 | pass |
| 同键和新键重复提交 | 每个场景失败后各重提一次 | 受控 transport.reply 调用次数保持 1 | pass |
| 关闭重开 | 关闭原应用和 SQLite，打开同一文件建立新应用 | 能查询原请求编号、原决定、原答案和 unknown；重复提交不再写出 | pass |
| 双语记录入口 | 打开中英文对话面板 | 两种语言均有审批与回答记录区 | pass（模板测试） |
| 实际浏览器交互与读屏 | 记录区、翻页、轮询保留和读屏 | 待实际浏览器复核 | not_run |
| 真实 provider 联合验收 | 实际审批、问答、断线和结果核对 | 用户手动复核 | not_run / user_manual_review |

复现命令为 node --experimental-strip-types --test apps/api/test/conversation-writes.test.ts。新增查询前，测试在历史读取处返回 404（RED）。新增查询后，文件关闭重开及重复提交断言通过。Web 入口命令为 node --test apps/web/test/conversation-view.test.mjs。

实现通过 GET /sessions/:id/reply-history 提供受 owner 会话保护的稳定分页，来自既有 provider_effects 和 provider_requests。记录在断开和重启后仍可读，不依赖当前 provider 连接。页面以 textContent 显示原答案，记录没有再次批准或发送操作。较早页面保留到用户返回最新。

当前协议的回复写出没有采纳回执。即使本地 effect 为 accepted，历史展示也保持 unknown，并提示核对原请求。发送前失败单独显示。现有待处理请求与原幂等键防重复机制继续承担发送保护。本次没有加入审批重试或推断 provider 已执行的对账规则。

完整检查结果见下方补记。整票验收与发布状态保持开放。

完整检查补记：本机权限下 npm run check 退出码 0，372 API / 134 Web / 31 Desktop 全通过，类型检查、构建、文档构建检查与契约审计通过。沙箱运行因既有 Windows 文件链接测试 EPERM 失败，未归为产品失败。完整检查完成后仅补记本验收文档与机器可读结果。
