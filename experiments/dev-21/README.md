# DEV-21 实际安装与外壳实验

执行日期：2026-12-01。规格基线：0.14。性质：throwaway bootstrap，**未宣称全票验收；用户后续明确跳过干净机验证，允许进入DEV-22**。

已交付单文件安装器 `dist/Board-Setup.exe`（可双击），包含 Node 26.13.1、Windows x64 启动器和受保护的本机服务。默认安装到 `%LOCALAPPDATA%/ACB-Spike`，安装结束自动打开桌面工作台。复核版为 `0.2.0-spike`；SHA-256 见 [lifecycle.json](evidence/lifecycle.json)。这是实验安装包，不包含项目、任务、SQLite 或真实聊天产品功能。

## 候选评估与决定

| 候选 | 当前证据 | 取舍 |
|---|---|---|
| Windows .NET Framework 启动器＋随包 Node＋WebBrowser 控件 | 实际编译、安装、鉴权渲染、双实例拒绝、服务崩溃重启及升级回退 | 直接利用 Windows 组件、无需开发 SDK；WebBrowser 是旧引擎，不能据此认定当前产品前端兼容。只选为 bootstrap 实验壳 |
| Electron＋内置 Node/Chromium | 本轮未安装或运行；不能声称已验证 | 可固定浏览器与 Node 版本；包体、Chromium 安全更新及 Node 隔离成本更高。现代产品壳的下一候选，需独立打包实测 |
| WebView2＋随包 Node | 本轮未运行 | 可用现代引擎；需证明 WebView2 runtime 缺失时的离线交付和安装权限。不能把本机存在 runtime 当成目标机保证 |

本轮 ADR 见 [ADR-bootstrap.md](ADR-bootstrap.md)。生产桌面壳尚未最终接收；不能把本实验的 WebBrowser 直接接入产品前端。

## 实测与未验证

[lifecycle.json](evidence/lifecycle.json) 记录 16 项本机实际结果；[shell.json](evidence/shell.json) 记录 7 项真实桌面进程结果。输入、预期在 `verify.py` / `verify-shell.ps1`，观察与 pass/fail 在 JSON。目标与测试数据全在本实验 `dist` 内，没有更改已有业务数据。

- 真实 v0.1.0 → v0.2.0 升级，包外 sentinel 保留；提取阶段失败不替换原包；移动旧包后提交失败会恢复旧目录。
- 3000 端口被占用仍使用随机 loopback 端口；仅使用包内 Node 且子进程 PATH 只含安装目录。未请求 PostgreSQL、Docker 或 npm。
- 无会话请求返回 401，伪 Host/Origin 返回 403，一次性 bootstrap 不能重放；秘密只经 stdin 和 POST header，不进入 URL 或日志。
- 工作台通过真实 WebBrowser DocumentCompleted 读取受保护响应文本证明渲染，未伪造 UI。CUA 可观察窗口存在，但内容捕获超时，无可接受截图。
- 第二次启动退出，只有一个壳和一个服务；终止服务后壳创建新 PID。运行中安装被锁拒绝。真实鉴权渲染后的 smoke-close 调用正常 Form.Close，验证 FormClosed 路径退出且服务没有残留。
- 卸载默认保留包外数据，显式 `--delete-data` 才清理实验数据。当前卸载入口是安装器参数，尚无普通用户图形化清理流程。
- **not_run：独立干净 Windows、无系统 Node/数据库/Docker 的真实机器；双击操作本身及窗口关闭按钮的 UI 点击；现代产品前端；安装中断电/磁盘满；代码签名、更新下载、完整业务迁移。**

本机环境见 [environment.json](evidence/environment.json)。该机已安装开发环境，且没有可调用的 Windows Sandbox，受限 PATH 测试不替代干净机器证明。自动化使用普通用户身份（非提升管理员），但突破执行沙箱以访问 loopback 和进程查询；这不等于请求系统管理员安装。

初次外壳未渲染的真实失败保存在 [shell-first-failure.json](evidence/shell-first-failure.json)：空 POST body 被 WebBrowser 作为 GET；改为非空 POST body 后复验通过。

## 验收边界

| 验收 | 本票当前判断 | 证据/缺口 |
|---|---|---|
| AT-054 | not_run（整体） | 实验包已实际安装；干净机器及产品协作闭环未执行 |
| AT-069 | not_run（整体） | 本机版本升级/回退/保留和正常退出通过；独立干净机、图形化清理未证实 |
| AT-080 | pass（本票证据分层） | 原型、实验安装包、软件基础检查、发布门槛分别记录；未声称可发布 |

没有把本票改为done。用户后续明确要求跳过独立干净机验证，本轮开发依赖据此放行，已进入DEV-22；该项仍是not_run，最终发布与现代壳/图形化清理仍需补证。

## 复现

构建环境需要 Node 26.13.1、Windows 自带 .NET Framework C# 编译器、PowerShell 和 Python；用户安装包不需要这些构建工具。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File experiments/dev-21/build.ps1 -Version 0.1.0-spike
Copy-Item experiments/dev-21/dist/Board-Setup.exe experiments/dev-21/dist/Board-Setup-v1.exe
powershell -NoProfile -ExecutionPolicy Bypass -File experiments/dev-21/build.ps1 -Version 0.2.0-spike
python experiments/dev-21/verify.py
powershell -NoProfile -ExecutionPolicy Bypass -File experiments/dev-21/verify-shell.ps1
```

需允许本机 loopback 连接与查询本实验进程；脚本不提升 Windows 管理员权限。包与隔离安装目录被 git 忽略，可由源码重建；本轮实际包保留在工作区。
