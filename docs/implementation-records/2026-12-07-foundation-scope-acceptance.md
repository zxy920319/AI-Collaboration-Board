# DEV01/22 基础职责接收

按0.14原票强制场景与各自AT职责接收。并非完整安装/协作/复盘联合验收，也不把用户试跑或新候选参考VM计为通过。

| 票 / 强制场景 / AT职责 | 实际输入、预期及观察 | 证据 | 结果 |
|---|---|---|---|
| DEV01 1 / AT001、044、049、068首页职责 | 无注册/邀请码/商业授权创建项目；创建后保持项目列表，空状态后可进入真实看板；初始owner配对是本机授权而非官方账号。 | 本次independent-closeout/dev-01/command.log及ui-results.json的19个实际浏览器场景；local-app.test.ts；原最终候选真实默认用户安装/独立VM第一项目及第一票证据 | pass |
| DEV01 2 / AT002、050 | 两项目任务/草稿/统计/背景隔离，唯一不可变key、冲突ETag、归档恢复与历史保留；背景跨项目分开。 | projects.test.ts；本次DEV01真实双项目/草稿/重启；backgrounds.test.ts及既有实际浏览器证据 | pass |
| DEV01 3 / AT045 | SQLite跨进程保持项目与owner，初始化幂等不创建第二owner；匿名/过期/登出会话先拒绝再缓存；意外服务退出关闭原生浏览器权限。 | store.test.ts、local-app.test.ts；本次DEV01真实服务/浏览器重开及权限退出 | pass |
| DEV22 1 / AT044、045、079回环职责 | 原生实际绑定127.0.0.1随机端口，256bit配对只走私有pipe；Host/Origin/CSRF/匿名/远端IP拒绝；返回元数据不含配对秘密。 | experiments/dev-22/evidence/runtime.json的10个真实进程HTTP场景；local-app.test.ts；本次DEV01阻止foreign loopback origin | pass |
| DEV22 2 / AT051基础持久职责 | 单owner/workspace；DDL/data/version/checksum同事务，故障回滚后可重试，未来schema拒绝；锁后复查版本；WAL/FULL、外键和有界读取设置保持。无需Postgres/Docker。 | store.test.ts、sqlite-read-settings.test.ts、upgrade相关测试；先前实际干净Windows同程序安装/随包Node，无系统Node/Postgres/Docker | pass |
| DEV22 3 / AT046、079目录/凭据职责 | Windows真实句柄校验目录scope；path traversal、symlink/junction越界、超限/撤销拒绝；CurrentUser DPAPI密文与原子首启；DACL移除第三方ACE；浏览器无长期provider秘密。 | local-files.test.ts、local-secrets.test.ts及本次prepared-browser.test.mjs；既有真实provider独立home授权证据 | pass |

新阶段完整门禁`experiments/dev-32/evidence/independent-closeout/check.log`退出0，393 API/143 Web/39 Desktop，Windows原生相关用例未skip，类型/构建及139操作/298schema文档契约通过。初次typecheck捕获新增测试的空数组隐式any，已加显式token_secret类型后完整重跑；失败日志保留为check-first-type-failure.log。

安装证据保留各自精确候选身份，不能把先前4f6008a4/4dbd65f6的VM结果改写成新阶段代码已在VM运行。DEV22只接收服务初始化、回环/目录/密钥及迁移的职责。物理双击、原生选择器、最后用户试跑、参考VM冷启动及官网发布留在相关交付/界面票。
