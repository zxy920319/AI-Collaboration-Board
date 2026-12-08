# 新项目启动说明与可复制指令（0.14）

以下启动请求不含凭据，可复制给正式开发项目；替换资料包根路径即可。

```text
请以这套0.14资料包开发本地AIwitchup，计划MIT开源。
入口：<资料包根路径>/README.md。先读docs/15-collaboration-mvp.md、00-product-brief、01-prd、02-ux、03-domain-data、04-ai-protocol、05-api-contract、06-architecture、07-security-ops、08-acceptance与contracts/openapi.json，再读09-roadmap、10-risks-decisions、相关DEV票与GLOSSARY。

已确认主线：下载双击安装器，不要求云注册、支付、部署或用户预装数据库/Node；Projects首页进入To do/In progress/Done三列，卡内可递归子看板。父卡显式验收收口，子卡变化使祖先收口失效。复盘附任务或根看板文档索引，不设第四列。Instructions为平台项目权威原件，owner发布，session显式版本/哈希确认；Spec可导入/修订；References只是资料入口。

使用Codex App Server为主线构建嵌入式对话：history、events、approval、thread resume及start/steer。用户保存决定后显式交回原AI session，保留owner和进度；送达/运行/验收分开。provider请求精确匹配requestID/thread/expected turn。managed单写者，external import未经验证只读；不保证任意Desktop thread控制或指定聊天deeplink，不把SDK当聊天widget。

每项目独立Skill/MCP锁定manifest；开工/继续核对版本、来源、checksum与readiness，可在已有授权内同步明确可信源，MCP认证独立人类授权。支持zh-CN/en不覆写输入原语言、照片自适应背景/上传/遮罩、系统SF Mono与随包DM Mono fallback。

工程默认Fastify/TypeScript本地bridge、打包Node、SQLite、数据目录外置；现有PostgreSQL健康基础不等于业务实现。DEV-21先锁定安装器外壳、升级签名与provider最小接入验证，有界spike不把主体验降为终端命令安装。先实现可验证闭环再扩展，保留ETag/幂等/epoch/context hash/完成安全门槛。所有API遵循0.14严格schema，不虚构已有能力。

禁止自动调度、任意shell API、远程URL抓取和浏览器凭据读取。备份schema_version2无秘密，恢复sessions unbound/inactive不重发旧决定。先运行结构校验并报告基线，再依依赖票实现并做各票验收；不把结构验证称为真实安装/AI接入成功。
```

当前只授权按开发票实现及测试；安装签名账号、外部发布目标或未给出的provider凭据不从正文推测。接入真实模型测试需要相应用户授权和安全登录；使用fixture可先完成无凭据契约测试。
