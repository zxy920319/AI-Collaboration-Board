# witchup高保真原型

当前版本 v2：基于已审阅 low-fi v0.3 的 Trello 式、摄影背景适配高保真原型。瓷白任务卡、分层半透明界面、长春花紫操作色、等宽排版。低保真文件保留，不与本目录共用可变状态。

## 打开与运行

可以直接用浏览器打开 `index.html`。推荐在工作区根目录运行：

```powershell
python -m http.server 4173 --bind 127.0.0.1
```

访问 `http://127.0.0.1:4173/prototypes/collaboration-hifi/index.html`。

## 走查入口

| 地址参数 | 页面 |
|---|---|
| 默认／`?scene=empty` | 空项目首页，先创建 Project 卡片 |
| `?scene=projects` | 两个明确的演示项目，点击进入独立看板 |
| `?scene=board` | 三栏项目看板 |
| `?scene=children` | 父卡的直接子看板 |
| `?scene=detail` | 等待用户决定的任务详情 |
| `?scene=instructions` | 当前权威项目指令与 session 已读版本 |
| `?scene=spec` | Spec 归档／修订 |
| `?scene=references` | 外部参考资料登记 |
| `?scene=toolset` | 项目 Skills / MCP 清单及各 session 环境 |
| `?scene=documents` | 项目根层文档索引 |
| `?scene=retrospective` | 原任务上的复盘详情 |
| `?scene=sessions` | 会话、版本与工具状态 |
| `?scene=board&background=1` | 直接查看背景选择面板 |
| `?scene=board&wallpaper=coast` | 相同任务，海岸背景 |
| `?scene=board&wallpaper=abstract` | 相同任务，抽象雨窗摄影 |
| 追加 `&lang=en` | 对应英文 UI；正文保留原始语言 |

这些参数只建立可重复演示场景，不是线上路由或持久化数据。默认入口仍遵守“创建项目 → 项目卡片 → 三栏看板”。

## 已保留的行为

- 多项目分别维护任务、指令、Spec、资源、工具配置与复盘；返回和切换时在内存保留。
- 项目与父卡均使用 To do / In progress / Done；任务进度、归属、运行观察及等待原因独立。
- 指令发布保留历史，各 session 单独核对；旧指令或必需工具未就绪时拒绝模拟完成。
- Spec 支持粘贴及浏览器本地导入 Markdown／文本，修订保留历史。
- MCP 待认证与 Skill 就绪分开。同步与认证只是演示，不操作本地工具。
- 任务／看板复盘在来源范围发起，索引引用原记录，支持零产出；结果须落实到对应原件。
- 中文／英文切换保留项目名、正文和当前表单草稿。
- 演示工具面板保留四条引导场景、自由模拟状态和操作记录。

## 文件

- `index.html`：应用框架和语义结构。
- `app.js`：low-fi 状态模型与高保真页面、双语、焦点和模拟交互。
- `styles.css`：统一视觉 token、组件与响应式布局。
- `assets/fonts/`：本地字体；`assets/icons/`：Lucide 图标及来源清单。
- `shots/`：实际页面截图；`validation.md`：验证结果及限制。
- [设计系统](../../DESIGN.md)／[产品上下文](../../PRODUCT.md)／[UX 规格](../../docs/superpowers/specs/2026-11-30-collaboration-workspace-ux-design.md)。

## 视觉与来源

用户确认的方向为 soft futurism / card-centric dashboard / tactile surfaces / photo-adaptive interface。照片作为环境层，导航、工具栏、列表有不同透明度，任务卡接近不透明。背景遮罩仅调整照片，不降低任务卡可读性；背景与首页封面按项目隔离。

UI 等宽字体优先使用系统已有的 SF Mono / SFMono-Regular；本目录自托管 DM Mono 作为回退。没有下载或分发 SF Mono 字体。中文字符由可用中文字体回退。旧 Instrument Sans 资产保留兼容原型历史，不是当前 UI 字体。

五张精选 Unsplash 照片均已本地化为 480 / 1600 / 2400px WebP，使用原生 picture/img + srcset 提供响应式资源，保留来源和摄影师署名，详见 [照片来源](assets/backgrounds/SOURCES.md)。各图对应 `.webp.json` 来源 sidecar；不是生成图。图标沿用 Lucide。

背景入口位于看板标题工具栏。可预览照片或纯色、调节 0–65% 遮罩、应用或取消；也可选择本机 JPG / PNG / WebP（最大 10 MB），以页面内 object URL 预览。精选照片不等于已接入 Unsplash 搜索 API。

桌面可在同一状态列内拖动排序；跨列不会绕过认领与验收。触屏仍通过原有任务操作进入和修改任务。当前不提供键盘拖动排序、持久化或照片云托管。

最新截图见 [SCREENS.md](SCREENS.md)，验证见 [validation.md](validation.md)。原 v1 检查结果已单独归档，不能作为新版通过或失败的证据。

## 边界

所有数据只存在页面内存；刷新重置。无真实账户、后端写入、文件托管、外部模型调用、工具下载、MCP 认证、Codex hooks 转发或发布。静态原型未承担生产安全边界；源低保真与真实 API 契约仍为不同交付。
