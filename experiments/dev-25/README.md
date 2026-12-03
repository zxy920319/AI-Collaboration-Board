# DEV-25 决定保存、原会话交回与只读对账

计划：`docs/superpowers/plans/2026-12-03-decision-handback.md`。FR-107 / AT-071。本地实现和故障测试不冒充真实 provider 接收证据。

## 已取得证据

- `apps/api/test/decisions.test.ts`：4项，原文/版本/未送达视图、保存零provider调用/零业务变更、旧epoch/snapshot/session拒绝、不可变/回滚和迁移23失败重试（1–22校验和不变）。
- `apps/api/test/provider-effects.test.ts`、`decision-delivery.test.ts`、`conversation-writes.test.ts`：19项，真实 SQLite 与路由、受控原生 transport 故障。覆盖落盘先于帧、known-unsent显式同key重试、并发竞争/旧worker隔离、丢失确认unknown禁重复、原thread精确历史关联、负证据仍unknown、receipt保留、业务进度不变。transport fixture不是live provider。
- `node experiments/dev-25/verify-ui.mjs`：10项实际应用/Edge/本机文件证据，`evidence/ui-results.json`。含本机保存、服务/浏览器重启、跨窗口要求变化、服务器201后人为丢响应并原key恢复、先保存后受管能力不足、真实Clipboard、390px无溢出。`evidence/decisions-mobile.png`已目视核对。无借用认证、无模型调用。

## 明确未验证

本应用独立登录后真实provider start/steer、approval/input、native进程崩溃后live对账仍not_run。独立测试工作台已准备，用户手动登录不构成已完成登录或已接收消息的证据。DEV21干净Windows机器仍用户跳过；参考硬件性能、真实部署、全产品发布均未通过本票推定。

## 数据与恢复

迁移23新增不可变decisions表与原子activity触发器；provider_effects保持原表结构，record追加attempt UUID/receipt状态。重启fence旧worker。无自动重发、无任务状态变更。known-unsent显式重试同key/body并重新核对当前授权；unknown只读对账或复制恢复。原生草稿保存exact text、编辑起点上下文与原请求身份，不含登录码/认证/二进制。

检查与最终独立审查结果在执行账本及后续证据追加；未宣称全票强制验收或发布完成。


## 独立审查与故障界面证据

一次独立只读审查提出8类重要问题，已进行一轮修复；未发起二次审查。`verify-delivery-ui.mjs` 的3项使用真实生产路由/SQLite/原生草稿/Edge，但provider通道与目录隔离证明为明确fixture，详见 `evidence/delivery-ui-results.json`，绝不作为真实登录或模型接收证据。先前失败日志 `tmp/dev25-delivery-ui.log` / `tmp/dev25-review-windows-red.log` / `tmp/dev25-review-api-red.log` 保留；对应修复后本地验证见 `tmp/dev25-review-ui-green.log`、`tmp/dev25-review-api-green.log`、`tmp/dev25-review-delivery-ui-green.log`。

修复范围：unknown转只读恢复并保留原命令；每page独立native草稿槽与租约/多个恢复实例；保存前核对服务端绑定摘要和原steer turn；同步捕获提交文本，后续输入另留草稿；禁止failed决定换key重建；完整单文本/正确turn的历史关联；旧决定页不被轮询替换；幂等键先校验后访问provider。已有原问题回答UI回归仍通过。

最终 `npm run check` 通过：174 API / 31 web / 3 desktop；类型、构建、文档125操作一致性通过。10项实际UI、3项明确provider-fixture投递UI通过。全部仍未commit，执行账本保留。live provider验收仍开放。
