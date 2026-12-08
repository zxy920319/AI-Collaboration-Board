# witchup 品牌与资源

产品名称统一使用小写 **witchup**，中英文界面均不翻译。Logo 采用已确认的双 Z 叠合 W、紫蓝渐变与两颗纯色星芒。

## 资源

- 主资源：[witchup.svg](../apps/web/src/assets/witchup.svg)，纯矢量路径与 SVG 渐变，不依赖字体或内嵌位图。
- 浏览器图标：[favicon.svg](../apps/web/src/assets/favicon.svg)。
- 移动端书签：[apple-touch-icon.png](../apps/web/src/assets/apple-touch-icon.png)。
- 生产构建从 `apps/web/src/assets/` 复制品牌资源，侧栏与页面图标使用同一份定稿轮廓。原型中保留一份相同 SVG。

星芒保持纯色：左 `#45158B`，右 `#0055CC`。W 保留定稿中的柔和渐变与弧形叠层边界。勿增加斜向色块或拉伸比例。

## 名称与兼容

- npm 工作区使用 `@witchup/*`，根包名为 `witchup`。
- CLI 主命令为 `witchup`；保留 `acb` 作为旧调用兼容别名。
- 外部 Agent skill 名称为 `witchup`，使用 `WITCHUP_CLI` 和 `WITCHUP_PROFILE`。
- 新安装默认使用 `%LOCALAPPDATA%/Programs/witchup` 和 `%LOCALAPPDATA%/witchup/data`。
- 优先接受 `WITCHUP_DATA_DIR` / `WITCHUP_AGENT_DIR`；仍接受旧 `ACB_DATA_DIR` / `ACB_AGENT_DIR`。已有旧数据与安装目录会继续原地使用，不自动搬移。
- `.acb-data`、备份格式、已有安装所有权标记、运行时协议及数据库标识保持兼容。这些是持久化格式，不是界面品牌名。
- 仓库地址、历史证据路径和 `AI-Collaboration-Board-Docs/` 等既有源码目录保留原路径，以免破坏引用及证据可追溯性。
