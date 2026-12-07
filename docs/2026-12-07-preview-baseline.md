# 本地试用基准与反馈入口

版本 `0.1.0-preview.20261207`，源码 `d1679b5d7267ec9da41db83f4d6a451f770b7772`。这是供本机尽快进入使用反馈的独立预构建快照，后续开发不覆盖此目录。

打开项目根目录 `dist/previews/acb-preview-2026-12-07-d1679b5`，双击 `Start-Preview.cmd`。无需运行 npm 或重新构建；使用本机已安装的 `C:\Program Files\nodejs\node.exe`（26.13.1）和 Microsoft Edge/Google Chrome。复制运行时在当前环境写入被拒，已从快照移除；本快照没有免运行环境或干净机承诺。

试用数据独立保存在 `%LOCALAPPDATA%\AI-Collaboration-Board-Preview\data`，没有自动迁移旧实验版或其他数据。关闭工作台窗口即可退出，之后用同一入口重开。首次试用可从项目→分类/任务→Spec/Instructions→手动推进状态开始，检查文档、搜索、活动、导出和加密备份；后续迭代以实际反馈为准。真实 Codex 登录、目录授权、对话/审批/交回仍由用户手动复核；审批异常恢复尚待下一阶段核对。

每次反馈附版本、页面、复现步骤、预期/实际、截图及重启后是否重现；不发送凭据、密钥或完整私人对话。保留此程序目录作为回看基准。换用新版本前从应用做加密备份并另行保管密码，避免混开版本；旧版本未必能读新版升级的数据。

实际验证：完整370 API/133 web/31 desktop、类型/构建/文档、10Python审计通过。独立快照在自有临时数据和浏览器资料上通过启动、实际页面、项目写入/显示、关闭重开保存5项检查；没有使用私人业务数据或真实 provider。证据 `experiments/dev-17/evidence/preview-smoke.json`。快照内保留 `preview-manifest.json` 和 `files.sha256.json`。

真实 provider 联合验收、产品安装/升级/卸载/干净机、真实原生恢复窗口及生产灾备均保留 `not_run/user_manual_review`，不是通过。此基准没有安装器、自动更新或代码签名；不要以 DEV21 旧实验安装器替代它。软件票和发布仍未全部关闭。恢复阶段的完整裁决及3项保留次要问题见 `docs/implementation-records/2026-12-06-upgrade-point-management.md`。
