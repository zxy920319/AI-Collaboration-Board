# DEV-13 范围验收接收

2026-12-07，以0.14票据三条强制场景和AT-006/021/025中本票承担的页面/版本/接入职责逐条接收。代码对应最终候选清单1b3c3bf244e2505fc0463002d6c4731358a0cf5b33de4fdf8e6b73bdbbc9facd；本次文档接收发生在构建后，不改候选实现。DEV07/12的既有本地阶段成果可供依赖使用，不把本票完成等同于它们或发布完成。

| 验收 | 输入/预期 | 本次观察 | 证据 | 结果 |
|---|---|---|---|---|
| 强制1 / AT-006页面职责 | 独立导航；保留中文原稿及来源；草稿/已发布/历史明确；发布v1再v2不改v1，冲突保草稿 | 导入预览零写；source原始/规范hash及版本关联保留；v2后v1仍原文；两写者冲突保留本机输入；重启/390px历史URL仍可读 | core-regression-2026-12-07/dev-13/command.log的第1–7及12个PASS；apps/api/test/document-pages.test.ts与specs.test.ts | pass |
| 强制2 / AT-025 | 复制项目/票/API/协议入口；不得复制令牌、cookie、provider秘密和私有路径；失败可感知 | 实际剪贴板逐值排除issued token/session credential/all owner cookies及注入私有路径；协议真实返回200；拒绝剪贴板保焦点及重试；兼容路径只写一次 | 同一命令第8–10个PASS及脚本中的逐值断言 | pass |
| 强制3 / AT-021页面职责 | 复制/阅读不得产生ack；真实授权ack才更新session版本；新发布后显示旧版本；hash规范可重放 | 复制前后ack完全一致；认证ack后显示v1；发布v2后显示需核对v2；CRLF/LF/中文/尾空格和不可变历史在当前API完整门槛中通过 | 同一命令第11个PASS；apps/api/test/instructions.test.ts、specs.test.ts；final-check-2026-12-07.log | pass |

以上相对证据目录前缀为experiments/dev-32/evidence/。本次DEV13实际浏览器命令退出0、12场景通过；当前完整门槛376 API/138 Web/33 Desktop与类型/构建/契约通过。源码实现已有一次独立阶段审查和首换行问题RED/GREEN，见2026-12-02-authority-document-pages.md；本次未假称新增独立复审。

裁决：DEV13本票范围完成，状态改done。DEV04的授权来源文件导入、DEV27真实原生选择器、DEV17整体闭环、DEV18用户试跑及DEV32发布仍由对应票负责；它们的共享AT不因本票接收自动通过。没有发布、提交或推送。
