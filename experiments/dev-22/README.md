# DEV-22 本地持久化与首批项目服务

2026-12-01；基线0.14；分支 `codex/dev21-dev23-local-foundation`。

用户明确要求跳过独立干净机验证后，本轮进入 DEV-22 与 DEV-01 的项目服务部分。干净机保留 `not_run / user skipped`，没有声称通过或豁免最终发布。DEV-21 的包仍是 bootstrap 实验包；当前真实服务不假称已经装进该包。

## 已实现与实证

- 实际服务由 `apps/api/src/server.ts` 启动，替换 PostgreSQL pool；移除 pg / @types/pg 依赖。默认随机端口0，仅绑定127.0.0.1，DATABASE_URL明确拒绝。
- 默认 `%LOCALAPPDATA%/AI-Collaboration-Board/data` 包外SQLite。schema1为身份/会话/授权/项目/幂等，schema2为项目配置与游标，schema3为按创建时间分页的可复用游标。DDL、数据、版本和checksum同事务提交；持有BEGIN IMMEDIATE后再检查版本，未来schema拒绝。
- 原生启动管道提供短时一次性256bit配对码；只输出非秘密监听端口。`/api/v1/auth/csrf` 签发cookie绑定nonce；`/api/v1/local/bootstrap` 经严格Origin/CSRF校验换取HttpOnly、SameSite=Strict `session` cookie。配对码不入URL、参数、日志或共享配置。
- 单owner、workspace保持稳定；cookie只保存SHA-256校验，闲置7天/绝对30天过期；logout撤销、过期和条件缓存都先验证身份；csrf由cookie单向派生，长期provider凭据不进入浏览器。
- Windows数据目录及既有子文件采用精确protected DACL，只允许当前SID与SYSTEM；保留原所有权，不要求WRITE_OWNER或管理员安装。显式Everyone权限在启动时清除；拒绝应用数据中的reparse point。
- 原生目录授权、真实路径检查、路径穿越/junction越界拒绝、撤销及读取上限。Windows实际打开FileStream后调用GetFinalPathNameByHandle验证句柄，再限量读取并复核；无浏览器任意文件/命令接口。
- Windows DPAPI CurrentUser加密provider测试秘密；落盘字节不含明文，key禁止目录穿越。非Windows凭据/文件句柄实现尚不可用，失败关闭。
- 真实项目GET/POST/PATCH：匹配0.14字段，唯一不可变key、创建/重命名/归档恢复、ETag、workspace/owner/规范路径作用域幂等、正文hash。同正文重试先重放，忽略重试时更新的If-Match；改正文409；旧ETag412；缺前置428。
- 项目列表按(created_at,id)稳定分页；游标受workspace、revision、limit、TTL限制，页面复用有效continuation，过期后更换cursor和ETag。权限先于缓存，项目互不覆盖。

[runtime.json](evidence/runtime.json) 是编译后真实服务通过loopback HTTP、停止进程再启动的10项结果：匿名401、配对201、真实项目创建、owner cookie与项目跨进程保留、同幂等键重放原项目、关闭原生管道退出0。该探针使用工作区专用隔离数据目录，完成后清理，没有替换用户数据库。

## 自动化与审查

根命令 `npm run typecheck`、`npm test`、`npm run build`、`npm run docs:check`；当前20个测试，覆盖文件型SQLite、迁移故障/版本竞争、会话及来源、真实Windows ACL/DPAPI/句柄、项目重启/冲突/分页。Windows junction 和loopback验收需要在执行沙箱外运行，但不用提升系统管理员权限；其他平台跳过Windows专用测试不代表支持。

独立只读审查发现的迁移锁、ACL、句柄、幂等、logout、API前缀/cookie等问题已修复，均有针对性的回归或原生实测。项目计数当前为0，因为尚无任务服务；不是用样例任务填充看板。

## 未完成与后续边界

DEV-22基础与DEV-01项目后端已有真实实现；不把两张完整软件票标done：原生目录选择器、安装器与真实服务整合、Projects首页连接真实接口、完整两项目草稿/任务/背景隔离尚未交付。`local/app.capabilities` 对嵌入聊天、start/steer、原应用链接、原生选择器、备份均返回false。

DEV-01前端接入及验收完成后才能按依赖进入DEV-02/03；本轮没有提前实现未授权的agent授权、Instructions发布、执行认领、provider投递或业务Done状态。DEV-23证明的能力尚未当成生产adapter自动打开。

数据库没有既有产品数据迁移输入；不自动转换旧PostgreSQL。失败迁移保留既有行并回滚半成品DDL，修正迁移后可重试；未来schema、checksum不同或私有目录加固失败均拒绝启动。

## 复现

```powershell
npm run typecheck
npm test
npm run build
node experiments/dev-22/smoke.mjs
npm run docs:check
```

`npm run dev:api`/`start`现在需要原生启动管道输入JSON `{pairing_code: <64 hex>}`，不能把秘密打印在终端作为普通用户启动方案。完整单击产品入口仍由安装器整合工作接收。无需启动compose或数据库容器。
