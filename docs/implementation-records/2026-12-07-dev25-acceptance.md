# DEV-25 范围验收接收

2026-12-07。按0.14 DEV25三条强制场景及AT-071的决定保存、原会话投递和异常恢复职责接收；不接受provider已理解、已执行或任务Done的推断。源码对应本次最终候选清单，机器可读精确身份见experiments/dev-32/evidence/final-package-2026-12-07.json。

| 条件 | 输入/预期 | 实际观察 | 证据 | 结果 |
|---|---|---|---|---|
| 仅保存不发送 | 原文保存；未送达仍需关注；owner/execution/epoch不变 | HTTP+SQLite测试及本轮真实页面确认原文/不可变版本；零provider effect；两窗口草稿与服务重开保持独立输入 | decisions.test.ts；core-regression-2026-12-07/dev-25/command.log的第1–3个PASS | pass |
| 原绑定投递前持久化 | 先保存决定再向原thread显式start/steer；不可借交回换归属 | 帧发送前已存在原决定；更改text/thread/session/epoch/问题版本或过时snapshot拒绝；真实provider接收原决定，ticket仍todo | decision-delivery.test.ts、conversation-writes.test.ts；real-unknown-2026-12-07.json | pass |
| 并发/未知响应保草稿 | 新Instructions后原ETag写入拒绝；响应丢失不得换键盲发 | 实际页面过时要求拒绝并保留原文；已提交保存丢响应用原键只生成一版；帧前再次核对authority/目录/绑定 | core-regression的DEV25第4–8个PASS；decision-delivery.test.ts | pass |
| 已知未发与未知分流 | 已知未发才显式原键重试；unknown先只读对账；无假Done | API覆盖known-unsent原键重试、wrong-turn/extra-content/empty-history仍unknown及worker fencing。真实turn/start产生效果后受控丢回执，同键/新键共1次原生发送；API和SQLite重开后原决定仍在，只读精确原thread对账为accepted，状态todo | decision-delivery.test.ts；real-unknown-2026-12-07.json | pass |
| 审批/回答消费后失败 | 关闭并重开可查原选择/问题/答案/ID；原键和新键不重复审批 | 受控transport.reply消费后抛错；真实文件DB重开，记录原操作/问题/答案、request/thread/turn和本地写出证据。失败每请求只1次transport.reply；真实原生approval/input各1次，同键/新键均不追加写出 | reply-recovery-2026-12-07.json；live-replies-2026-12-07.json；real-reply-history-2026-12-07.json | pass |
| native崩溃与只读历史 | 旧待批请求失效，续接原thread，不自动重发 | 终止仅验收自有App Server；旧approve零写出，原thread恢复，新thread=0。安装态实际浏览器显示原操作/问题/答案，历史无再次审批表单，分页焦点和旧页保持 | live-crash-2026-12-07.json；candidate-smoke.json；core-regression的DEV25第9–10个PASS | pass |

以上测试源码位于apps/api/test/，JSON证据分别位于experiments/dev-24/evidence、dev-25/evidence及dev-32/evidence。当前完整门槛376 API/139 Web/33 Desktop与类型/构建/契约通过；本轮DEV25真实浏览器10项通过。原有阶段审查的8类实质修复和本轮Standards审查的历史焦点修复已保留RED/GREEN，不假称第二次独立复审。

边界：真实效果后的受控回执丢失不称为现场物理断网。JSON-RPC reply没有provider采纳回执，所以历史保留unknown和local_write_recorded，不自动提升accepted、不开放再次审批；用户可以核对原操作/问题/请求与thread历史。只读对账不调用send。外部读屏、原生目录选择器、正式安装发布与最终用户试跑由其他票承担，不改变本票结论。

裁决：DEV25本票范围完成，状态done。接收限定为本票职责，不表示DEV24或整个产品完成，没有提交、推送或发布。
