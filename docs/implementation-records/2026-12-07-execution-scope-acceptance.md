# DEV06/08/09 身份与执行职责接收

按0.14原票的强制场景接收；provider登录与本地token分开，目录身份按契约为project/host/workspace标签声明，业务执行不冒充操作系统进程。不会把stop/handoff记成已经终止外部工具，也不会把running自报当可信provider事件。用户试跑、实际读屏、完整清洁安装协作闭环由对应票继续承担。

| 票 / 强制场景 / AT职责 | 实际输入、预期及观察 | 证据 | 结果 |
|---|---|---|---|
| DEV06 1 / AT030、046、047 | 一次性秘密、轮换/撤销/过期、缓存游标与幂等重放均重查当前授权；Bearer无效不回退owner cookie。真实界面关闭即去除明文，原生draft不含秘密，独立DPAPI密钥及真实服务重开。 | agents.test.ts、sessions.test.ts；DEV06 ui/runtime-results；identity-context.log 26/26 | pass |
| DEV06 2 / AT001、063身份职责 | 同一Agent父token派生三个session独立凭据，同时认领/开始三票；三执行ID唯一，兄弟session报告403，自己的201；撤销父token后全部401，未偷偷结束原业务执行。跨项目/历史/游标访问仍拒绝。 | executions.test.ts新增three sessions；agents.test.ts grants/history；sessions.test.ts three credentials | pass |
| DEV06 3 / AT010、062授权职责 | 有grant的真实session无需owner预指派即可认领；缺grant/错误session/长期规则/扩大grant/自批操作拒绝，权限不能借请求body UUID取得。 | executions.test.ts session credentials；sessions.test.ts planning grants；candidates.test.ts owner-only审批 | pass |
| DEV08 1 / AT073启动门槛职责 | manifest与本session核对、缺工具/待认证/旧snapshot阻止start，不产生execution；合法当前核对记录不可变ack。 | executions.test.ts tool gaps；tools.test.ts及相关工具测试（完整门禁中）；此处不宣称外部MCP账号已认证 | pass |
| DEV08 2 / AT013、022 | 20个不同key同时start恰好一成功，同key返回同execution；真实HTTP/browser运行。 | executions.test.ts twenty starts；independent-closeout/dev-08/command.log 6场景，run.json exit0 | pass |
| DEV08 3 / AT023、063目录职责 | 相同project/host/workspace阻止第二执行，另一标签可并行；实际服务/浏览器重开保留占用，不按沉默时间释放。 | executions.test.ts filesystem claims；DEV08本次真实browser第2/4项 | pass |
| DEV08 4 / AT058 | 第二子卡插入故障回滚原执行/epoch/claims/事件；成功split产生稳定子ID、增加epoch、结束父执行，父不能再start；owner能恢复disabled Agent占用。 | executions.test.ts split fault/disabled Agent；DEV08本次第5项 | pass |
| DEV09 1 / AT014、065记录职责 | server时间为准，future client时间独立标注；无可信provider事件保持unknown，普通轮询不调用模型；未汇报/idle不推断Done或释放。 | lifecycle.test.ts append-only；DEV09本次前4项；codex-projection及既有真实provider runtime证据 | pass |
| DEV09 2 / AT015 | block保持原execution和claim；旧context不能resume，显式新ack后同execution恢复；开始前阻塞回todo。 | lifecycle.test.ts block/resume；transitions.test.ts before-start；DEV09本次第5/6项 | pass |
| DEV09 3 / AT016 | handoff包含成果、未提交修改、验证和下一步，结束旧execution并增加epoch；旧写拒绝，明确新start/stop释放当前占用，历史保留。 | lifecycle.test.ts handoff；DEV09本次第7/8项及重开持久化 | pass |

本次实际命令：identity-context五测试文件26/26通过；acceptance-supplement-green包含全部6个lifecycle用例；`node experiments/dev-32/run-scoped-flow.mjs dev-08` 与 `dev-09` 均退出0，各6及10项真实浏览器场景，原证据未覆盖。目录均为独立随机tmp，未触碰用户默认试用目录。`run.json`包含原驱动和本次适配驱动hash。全部新代码的完整门禁结果在同目录check.log，只有该命令完成后才报告全量结果。

AT065中最终用户60秒主观定位验收、AT073真实外部工具认证及AT054整机协作/复盘联合流程未借本票职责接收而变为通过，仍由对应界面/工具/交付票记录。真实Codex发送、审批、问答、单写者和崩溃续接已有独立原始证据，亦不冒称上述业务stop已发送外部进程终止指令。
