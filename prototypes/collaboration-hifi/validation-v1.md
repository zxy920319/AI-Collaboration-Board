# 高保真原型验证记录

日期：2026-11-30。交付为静态交互原型，待用户视觉审阅。

```text
GATE: OPEN 19 (rounds used up)
```

整体门禁没有通过。第三轮保留 19 项未豁免结果，主要来自营销页全屏 hero、整屏分节、单一容器和促销内容规则与已确认工作台结构的冲突；不将其写成 PASS。5 项具明确范围的豁免列于下方，未修改检查器、未隐藏页面内容或添加虚构数据绕过检查。

## 已完成检查

| 检查 | 结果与范围 |
|---|---|
| JavaScript 语法 | node --check 通过 |
| 文案 lint | 初始 index.html：0 FAIL、0 WARN；静态 shell 检查不代表全部动态文案人工审阅已完成 |
| 一致性／可访问性 | 1440、1024、820、768、390 的初始页面检查；spill、off-viewport、overlap-text、collide、contrast、text-contrast、button-contrast、field-label、heading-order、tabindex、focus-ring、focus-visible、focus-hidden、lang、assets、forms 等通过。营销结构项未通过 |
| 320px 窄屏 | 原检查中 0 横向越界；发现的小触控目标已调整为手机至少 44px，最终门禁没有将其列为 open FAIL |
| 实际截图 | 1440×900 Projects / Board / English Instructions，1024×768 English Board，820×1180 Toolset，768×1024 Task details，390×844 English Board 已生成并查看 |
| 性能 | 1440 与 390 初始页各 3 次，本机 CPU 模式：全部 PASS，0 FAIL、0 WARN；不是线上性能承诺 |
| 状态模型 | 单次运行的内存操作核对见下文；未新增自动化测试套件 |
| 独立 layout checker | 在应用 shell 上报 Cannot read properties of undefined (reading map)，随后 r.sections is not iterable；未把该检查计为通过，也未改检查器 |
| Impeccable detector | 2 WARN，详见下文；并非全部检测零问题 |

## 状态操作核对

- 创建项目保留 Projects 首页；点击才进入空项目看板。
- 创建 Project B 后没有 Project A 的任务；回到 Project A，原草稿仍保留。
- Instructions 升级后，旧 session 的提交完成被拒绝，任务保持 In progress。
- 核对指令及模拟工具同步后，MCP 认证前 contextReady 为 false，认证后为 true，随后可按证据完成。
- 看板复盘记录范围快照；任务复盘关联原任务与 retrospective tab。
- 零产出关闭复盘后，未完成任务仍为 In progress。
- 子看板的问题筛选保留当前父范围 AB-10。

这些核对执行真实 app.js 中的状态转换函数，但没有连接真实服务器或外部 AI。low-fi 的已有流程为本轮复用基线；不能由状态函数核对代替完整浏览器点击、并发或真实接入验收。

## 性能记录

| 宽度 | 检查 | 值 | 结果 |
|---|---|---|---|
| 1440 | total transfer | 143.3 KiB | PASS |
| 1440 | requests | 9 | PASS |
| 1440 | font files | 2 | PASS |
| 1440 | long tasks | 0 | PASS |
| 1440 | blocking time | 0 ms | PASS |
| 1440 | FCP (CPU, relative) | 36 ms | PASS |
| 1440 | LCP (CPU, relative) | 36 ms | PASS |
| 1440 | layout shift | 0.000 | PASS |
| 1440 | broken requests | 0 | PASS |
| 390 | total transfer | 142.9 KiB | PASS |
| 390 | requests | 8 | PASS |
| 390 | font files | 2 | PASS |
| 390 | long tasks | 0 | PASS |
| 390 | blocking time | 0 ms | PASS |
| 390 | FCP (CPU, relative) | 32 ms | PASS |
| 390 | LCP (CPU, relative) | 32 ms | PASS |
| 390 | layout shift | 0.000 | PASS |
| 390 | broken requests | 0 | PASS |

## 五项豁免及原因

| 检查 | 位置 | 原因 |
|---|---|---|
| hero-fill | main#main > section.project-empty "从第一个项目开始" | The approved surface is the Projects application home. Its page header and empty collection must remain visible together, rather than becoming separate full-screen marketing hero sections. |
| no-visual | main#main > section.project-empty "从第一个项目开始" | This is an empty project collection with a real folder icon and working create-project action. It is not a feature-marketing section and should not invent photographs, data or a product mockup inside the product. |
| button-styles | (one screen) | This is the approved application workspace. A selected navigation destination is a stateful navigation item, not a third call-to-action style; actual actions retain one primary and one secondary recipe. |
| copy-headline | main#main > header.page-head > div > h1 "项目" | The Chinese application heading 项目 names the current Projects destination. Replacing it with an English sales headline would violate the approved bilingual application navigation. |
| moment-none | (the page) | This is an Operate surface based on the approved interactive board, not a promotional landing page. Continuous or scroll-driven award-site moments would interrupt the task; only responsive UI feedback is used. |

## 最终 19 项 open FAIL

保留原始判定及位置，逐项可追溯。下表均针对初始空 Projects 页面；此页属于任务操作界面。对应判断是本次设计者的适用性判断，不是工具自动通过或用户另行批准的豁免。

| # | 检查 | 位置 | 检查器原始原因 | 本交付处理 |
|---|---|---|---|---|
| 1 | flush | main#main > header.page-head > div > p "将目标、AI 会话和工作成果组织在一起。" | its last line sits 4px above the rule on top of section.project-empty | 空状态面板与应用页头为独立分组，按工作台间距保留；实拍截图未见文字重叠。 |
| 2 | cta | main#main > div.sample-row "想先走查完整的协作流程？ 打开示例项目" | the last section before the footer ends with no button | 已有真实可用的创建和演示动作；不增加营销转化结尾。 |
| 3 | copy-fact | main#main > header.page-head > div > h1 "项目" | the first screen holds no number, price, date, place, platform or genre | 空项目集合不编造价格、客户或效果数字；任务状态与来源在项目内展示。 |
| 4 | empty-area | main#main > section.project-empty "从第一个项目开始" | 76% of the section is empty: 79% beside content that covers under half the container, in its 280px of rows (WARN over 35%, FAIL over 50%) | 这是无数据的首次使用状态；不填入伪造任务或无关图片。 |
| 5 | hero-screen | main#main > header.page-head "项目将目标、AI 会话和工作成果组织在一起。创建项目" | the hero ends at 174px on a 900px screen, 726px above the fold: it ends at the fold, 1px either way (SR-1) | 保留应用内的紧凑页头、空集合和页脚；不改成营销页每节一屏。 |
| 6 | hero-screen | main#main > section.project-empty "从第一个项目开始创建一张项目卡片，进入三栏看板，再接入你的 AI 会话。创建项目" | 698px of the next section shows on the first screen (from 202px on a 900px screen): nothing below the hero shows at load (SR-1) | 保留应用内的紧凑页头、空集合和页脚；不改成营销页每节一屏。 |
| 7 | section-height | main#main > div.sample-row "想先走查完整的协作流程？打开示例项目" | the section is 57px tall (0.1 screens), 843px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2) | 保留应用内的紧凑页头、空集合和页脚；不改成营销页每节一屏。 |
| 8 | section-height | div.shell > div.workspace-main > footer.app-footer "高保真原型 · 连接和执行均为演示演示工具" | the section is 61px tall (0.1 screens), 839px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2) | 保留应用内的紧凑页头、空集合和页脚；不改成营销页每节一屏。 |
| 9 | section-air | main#main > section.project-empty "从第一个项目开始创建一张项目卡片，进入三栏看板，再接入你的 AI 会话。创建项目" | the content fills 34.7% of the section's height (125 of 360px): 55% or more (40% WARN) (SR-3) | 保留应用内的紧凑页头、空集合和页脚；不改成营销页每节一屏。 |
| 10 | one-section | main#main > header.page-head > div > h1 "项目" | the screen at scroll 0px (stride 0) shows 70px of section 1 and the heading of section 1 whole and the content of 4 sections, over 24px each beside section 2: a screen shows one section (another may peek 8px, 24px WARN) (SR-4) | 保留应用内的紧凑页头、空集合和页脚；不改成营销页每节一屏。 |
| 11 | container-edges | main#main > section.project-empty "从第一个项目开始创建一张项目卡片，进入三栏看板，再接入你的 AI 会话。创建项目" | the content of section 2 runs 658px from the left and 426px from the right (read from its outermost blocks: no .wrap): the page's container starts at 264px; 658 and 426px are not one margin; the margin is 64-120px at 1440px (one container, equal margins, 2px either way) (SR-6) | 保留侧栏＋主工作区以及居中空状态；内容左右在主工作区对齐，不采用营销页全站 .wrap。 |
| 12 | container-edges | div.shell > div.workspace-main > header.topbar "项目交互原型界面语言中文English" | the nav's content runs 292px from the left and 32px from the right (read from its outermost blocks: no .wrap): the page's container starts at 264px; 292 and 32px are not one margin; the margin is 64-120px at 1440px (one container, equal margins, 2px either way) (SR-6) | 保留侧栏＋主工作区以及居中空状态；内容左右在主工作区对齐，不采用营销页全站 .wrap。 |
| 13 | container-edges | main#main > header.page-head "项目将目标、AI 会话和工作成果组织在一起。创建项目" | the content of section 1 runs 264px from the left and 32px from the right (read from its outermost blocks: no .wrap): 264 and 32px are not one margin; the margin is 64-120px at 1440px (one container, equal margins, 2px either way) (and 1 more like it: "高保真原型 · 连接和执行均为演示演示工具") (SR-6) | 保留侧栏＋主工作区以及居中空状态；内容左右在主工作区对齐，不采用营销页全站 .wrap。 |
| 14 | container-edges | a.skip.skip-link "跳到工作区" | a <a> at the top of the page, outside header.nav, main, footer.closing and nav.actionbar (SR-6) | 保留侧栏＋主工作区以及居中空状态；内容左右在主工作区对齐，不采用营销页全站 .wrap。 |
| 15 | container-edges | div.shell "witchup P个人工作空间个人项目与 AI 协作 工作空间 项目空间设置 空间设" | a <div> at the top of the page, outside header.nav, main, footer.closing and nav.actionbar (and 4 more like it: "项目将目标、AI 会话和工作成果组织在一起。创建", "从第一个项目开始创建一张项目卡片，进入三栏看板，", "想先走查完整的协作流程？打开示例项目") (SR-6) | 保留侧栏＋主工作区以及居中空状态；内容左右在主工作区对齐，不采用营销页全站 .wrap。 |
| 16 | container-edges | main#main > section.project-empty > h2 "从第一个项目开始" | 1 text block starts on a left line at x 359, 95px from the container's left: text starts on the container's left, or on one split line (x 751, 848, 945) (SR-6) | 保留侧栏＋主工作区以及居中空状态；内容左右在主工作区对齐，不采用营销页全站 .wrap。 |
| 17 | container-edges | main#main > section.project-empty > p "创建一张项目卡片，进入三栏看板，再接入你的 AI 会话。" | "创建一张项目卡片，进入三栏看板，再接入你的 AI 会话。" is set centred across 355px, over half the 355px container: text that wide is set left (SR-6) | 保留侧栏＋主工作区以及居中空状态；内容左右在主工作区对齐，不采用营销页全站 .wrap。 |
| 18 | flush | main#main > header.page-head > button.primary "创建项目" | its button sits 0px above the lower edge of header.page-head, where the ground changes to section.project-empty | 空状态面板与应用页头为独立分组，按工作台间距保留；实拍截图未见文字重叠。 |
| 19 | container | page | no .wrap | 保留侧栏＋主工作区以及居中空状态；内容左右在主工作区对齐，不采用营销页全站 .wrap。 |

## 警告与限制

- 最终 gate 另报 8 WARN：包括导航选中态被当作按钮风格、中文标题词数、主动作营销重复、侧栏文字居中、标题与右侧动作距离等。原始记录保留于 gate-results.json。
- Impeccable 的字体 WARN 指向 Instrument Sans：保留技能首轮抽取的字族，不为检测器重新抽取视觉。
- Impeccable 静态 hover 对比 WARN 推断为青柠文字叠青柠底；实际 .primary:hover 明确使用深色文字 #182010，a:hover 仅作用于链接。浏览器一致性检查的 contrast / text-contrast / button-contrast 通过；此警告保留为静态规则的选择器适用性差异，不伪造为 detector 零告警。
- 没有残留摄影／模型／品牌素材占位需求；本原型不承诺资源托管。正式产品名称、标识和生产域名待确定；canonical 未配置。
- 未进行 screen-reader 用户实测、完整键盘人工走查、真实 API / Codex hook 链路、并发、持久化、恢复或生产安全验证。高保真页面不等于已实现服务。

## 原始证据

- [最终 gate 记录](gate-results.json)
- [五尺寸一致性记录](consistency-results.json)
- [性能记录](perf-results.json)
- [实际页面截图](SCREENS.md)
- [页面、交互和实施交接](INTERACTIONS.md)

## 使用的检查命令

```powershell
node <skill>/scripts/copy-lint.mjs prototypes/collaboration-hifi/index.html --kind software
node <skill>/scripts/consistency.mjs prototypes/collaboration-hifi/index.html --widths 1440,1024,820,768,390 --rhythm-widths 1440,820,768,390 --profile .taste-skill/chrome-hifi-check --page software --category 'AI project collaboration workspace' --primary 'Create project'
node <skill>/assets/layout/check.mjs --url prototypes/collaboration-hifi/index.html --profile .taste-skill/chrome-hifi-layout --sizes 1440x900,1024x768,820x1180,768x1024,390x844
node <skill>/scripts/perf.mjs prototypes/collaboration-hifi/index.html --profile .taste-skill/chrome-hifi-perf --json prototypes/collaboration-hifi/perf-results.json
node <skill>/scripts/gate.mjs prototypes/collaboration-hifi/index.html
```

<skill> 为本机已提供的 design-taste-frontend 技能目录。色板脚本使用 Node module loader 适配本机 Node 26 的模块识别，没有改动技能源码。
