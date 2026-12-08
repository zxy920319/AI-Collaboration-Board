# DEV-04 范围验收接收

按0.14票据三条强制场景及AT-005/006/074中Spec职责逐项接收。代码对应39d1d685候选，清单SHA256为9b1ef69eea9ff55f7dcdb1598ac574737a1c6cdb0a6d4df393295b47374dad85；本接收发生在构建后，不改候选实现。前置任务定义/依赖接口已有本地可用成果，正式票据状态另记。

| 验收 | 输入与预期 | 实际观察 | 证据 | 结果 |
|---|---|---|---|---|
| 强制1 / AT-074 Spec职责 | 导入中文Markdown及来源；确认前零发布，取消不修改当前版本 | 原始来源/规范hash及版本关联保留；原生浏览器导入为草稿，无隐式发布；source与publish事务故障回滚，未发布原件不泄漏给agent | `document-pages.test.ts`两个来源/原子性用例；当前DEV04浏览器命令前两项PASS，DEV13来源页面/预览回归 | pass |
| 强制2 / AT-006 | v1之后编辑/发布v2不改v1；仅关联活跃任务过期 | 不可变历史、规范化CRLF与尾空格、关联/无关context区别及幂等发布均通过；浏览器修改草稿后仍显示精确原发布内容，实际服务重开保留文档/引用 | `specs.test.ts`发布/失效/历史/规范化用例；当前DEV04浏览器第3–5项PASS | pass |
| 强制3 / AT-005及AT-006引用职责 | 超五引用、跨项目、未发布Spec的代码start及未完成引用归档拒绝 | API逐项拒绝非法引用/准备/归档，原合法引用与历史保留；实际浏览器任务引用同项目真实Spec ID | `specs.test.ts`scope/five/publication/archive与code preparation用例；当前DEV04第4项PASS | pass |

浏览器新日志为`experiments/dev-32/evidence/outline-regression-complete-2026-12-07/dev-04/command.log`，命令退出0，5项PASS；历史证据逐字节保留。完整门禁为`outline-reviewed-check-2026-12-07.json/.log`：383 API/143 Web/33 Desktop与类型/构建/139操作/298schema通过。对应测试文件位于`apps/api/test/`；DEV13当前浏览器日志同目录的dev-13。

本票按Spec输入、来源、修订、引用与发布职责完成，状态done。AT-074中的其他References类型、原生选择器及外部事实由DEV27承担；AI端到端、辅助技术、安装与发布组合场景仍由相应票承担。本接收不将这些共享AT的其他职责计为通过。
