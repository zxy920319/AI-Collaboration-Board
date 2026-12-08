# 剩余六票接收

2026-12-08，用户授权继续完成剩余票据。当前接收32张done，0张in_progress。

用户明确豁免DEV18/32公开发行验收、真实OAuth账号联调、本次干净机重跑，以及实际用户试跑和外部辅助技术体验。原始未执行与失败记录保留。历史VM实测继续作为对应程序版本的证据。

DEV14按AT035的“满足实测性能目标或记录差距”条款接收。参考4vCPU/8GiB机器的搜索、导航、读写已有实测，完整冷启动10863ms的差距保留。活动游标、离线恢复、未来客户端时间和审计事务依据DEV14实际浏览器、并发写与API回归接收。

DEV17接收权限、并发启动、epoch/context、原子完成、令牌、导出恢复、秘密保护的实际回归。真实Codex单写者、审批、提问回复、busy steer、崩溃重连与原thread只读对账依据DEV24/25真实证据。新的安装态两Git检出实际取得A提交、核对祖先、完成B、显式复盘、重开保留结果7项通过，证据experiments/dev-32/evidence/two-checkout-retro-2026-12-08。

DEV18/21/32接收双语指南、许可清单、源码快照和固定依赖、安装升级回退及保留/清理生命周期8项。Windows Shell open在隔离默认目录自动启动随包服务和浏览器通过。长路径安装复制和卸载在Windows PowerShell5.1出现真实失败，已改为扩展路径文件操作，并补深层依赖回归。物理鼠标双击属于用户豁免的人工体验范围。

DEV26已补独立MCP-Login.cmd登录/撤销入口。原生公共客户端使用外部浏览器、回环回调、state、PKCE S256、资源绑定和显式端点。access token由当前用户DPAPI加密，限定项目/session/清单修订/内容与资源。代理仅在原生HTTPS边界附加凭据，过期或撤销恢复auth_required。采用手动注册公共客户端、同源授权/token端点、access token到期重新登录的有界支持，详见双语指南。真实账号成功按用户决定豁免。静态同步、授权撤销、缓存、原thread刷新和未知结果只读对账沿用已接收证据。

凭据专项7项和正常原生绑定/凭据撤销readiness专项通过。完整门禁与最终候选身份在本日交付记录中补记。源码基于924f4c7加dirty工作区，候选源码文件SHA256可追溯。

## 最终交付

最终完整门禁退出0，420 API /146 Web /39 Desktop，142接口、302命名schema；类型、构建与文档契约通过。日志experiments/dev-32/evidence/completed-tickets/tickets-complete-check-20261208.log。

最终候选e01bcd4d安装生命周期8项全部通过，证据experiments/dev-32/evidence/final-lifecycle-2026-12-08.json。最终随包Node的安装态双检出协作、显式复盘与重开7项通过，证据experiments/dev-32/evidence/final-two-checkout-retro-2026-12-08/ui-results.json。Shell open通过证据为shell-open-2026-12-08.json对应a34f9913，最终包后续增加长路径卸载修复及接收文档，安装自动打开路径已保留。

Windows x64未签名ZIP为dist/packages/AI-Collaboration-Board-0.1.0-candidate-20261208-e01bcd4d-win-x64.zip，281785829字节。SHA256为36dad7806090ffd3b1e24dd6799ef2a0dd12794c92da576c71c3f4da974bb82c。3111项分发文件、403项源码快照和ZIP CRC通过，清单SHA256为844fdca761d0e2ea167fad91e60c25680edb1ecb02347ffddc1e96398d0f41fb。机器身份记录experiments/dev-32/evidence/completed-tickets-package-2026-12-08.json。

用户默认试用安装维持原版本。最终交付提供独立安装包。代码与包仍以dirty工作区来源和精确文件校验追溯，未创建提交或公开发行。
