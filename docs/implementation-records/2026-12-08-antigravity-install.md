# AICOLLABORATION-007 Antigravity 安装与上下文读取

提供 Antigravity 工作区 skill 安装入口，独立使用 antigravity profile。重复安装相同内容成功，已有不同内容保留；未指定工作区时明确要求 WORKSPACE_REQUIRED，避免安装到客户端不识别的目录。

真实本机 Antigravity CLI 1.5.26 加载安装后的 skill，通过实际 CLI status/context 读取隔离临时项目的身份与指定票据，包括 Instructions v1 和关联 Spec v1。服务端请求元数据确认实际鉴权 session 与测试 profile 一致，所有 agent 操作为 GET，回读票据仍为 todo。证据为 experiments/dev-external-agents/agy-read.json，包含构建版本、二进制摘要和脱敏请求时间线。

首次自然语言汇总抄错了一个会话标识。验收随后改为核对服务端实际鉴权 session 和请求路径，避免把模型转述当作平台事实；最终真实读取测试通过。安装自动化 2 项通过。完整 npm run check 通过，API 423、Web 148、桌面 39、CLI 15 项成功。
