# DEV-21 / DEV-23 执行证据与后续依赖

日期：2026-12-01。规格基线：0.14。原始工作区大量未提交文档修订已保留，首阶段成果集中在 `experiments/dev-21`、`experiments/dev-23`，后续本地实现位于 `apps/api/src/local` 与 `experiments/dev-22`；没有提交、回滚或覆盖原有改动。

## DEV-21 安装器与桌面外壳验证

[实验报告](../experiments/dev-21/README.md)、[bootstrap ADR 与发布检查表](../experiments/dev-21/ADR-bootstrap.md)。实际安装包为 `experiments/dev-21/dist/Board-Setup.exe`（Windows x64、v0.2.0-spike、内嵌 Node 26.13.1）。默认双击安装自动打开受保护的本机工作台，仅为 bootstrap。

16项安装/HTTP场景及7项桌面进程场景已通过，含不同版本升级、两个失败阶段回退、包外数据保留、鉴权、端口占用、单实例、服务崩溃重启和正常 FormClosed 清理。独立干净机、现代生产壳与图形化卸载清理仍未证实，不把受限 PATH 代替干净机。

## DEV-23 Codex 协议与单写者验证

[实验报告、版本矩阵与能力声明](../experiments/dev-23/README.md)。真实0.167.0与官方独立0.172.0已运行；后者完成同 thread 提问/回答、输入 request、真实工具审批执行、busy steer、错误 turn ID、历史恢复、调用确认丢失后的关联对账及本地跨进程锁验证。

提前硬断线可能没有可靠历史，保持 unknown、不自动重发。外部桌面导入/打开能力关闭。OS lease 是本应用协调器能力，未证明外部客户端也遵守；生产受管存储与跨客户端 writer 边界仍需接收。

## 依赖推进结论

两项已取得实际证据。用户随后明确回复“跳过”独立干净机验证，并要求继续；该项记录为 `not_run / user skipped`，不是通过，也不推断为最终发布豁免。按这一明确指令，本轮已进入DEV-22本地基础及DEV-01项目服务，详见[后续实证报告](../experiments/dev-22/README.md)。

SQLite、原生配对/会话、目录及凭据隔离和项目CRUD已实际运行；DEV-01的Projects首页、完整产品安装整合及后续DEV-02/03还不能标完成。未验证的外部桌面写入能力保持关闭；不把实验协议脚本直接接成生产投递。

## 软件基础检查

当前已运行根目录 `npm run typecheck`、`npm test`、`npm run build` 与 `npm run docs:check`；20个测试通过。真实编译服务还通过loopback HTTP、跨进程重启、项目/会话/幂等保留验证。文档一致性仍为66份Markdown、84 FR、80 AT、32张票、91项操作；不把其通过当成产品验收。

## 变更与接收方法

新增安装器源码、构建脚本、真实安装/进程探针、协议探针、Windows lease 示例、脱敏事件、关键协议类型快照、哈希、ADR、版本和验收结果。后续已新增真实本机认证/项目接口与3个SQLite迁移，移除运行时pg依赖；没有静默导入旧PostgreSQL。实验目录 git 忽略 dist、完整生成协议和空测试工作目录；安装包实际保留在工作区，源码可重建。下游应接收报告、具体 JSON/transcript 和运行条件，不直接把 throwaway 脚本合并成生产实现。

## 真实 Projects、分类与任务准备进展

2026-12-01后续：DEV-01首页与项目设置已连接实际SQLite服务，现代Edge/Chrome沙箱启用，通过私有pipe连接；原生草稿存储跨随机端口及浏览器重启保留。19项真实浏览器场景见[Projects结果](../experiments/dev-01/evidence/ui-results.json)。

DEV-02已实现分类树与嵌套卡结构、8层深度及同项目约束、活跃子树保护、有效叶子进度、原子审计、稳定标识与显式冲突草稿恢复。8项真实场景见[嵌套卡结果](../experiments/dev-02/evidence/ui-results.json)。补齐GET分类列表和范围进度两个契约缺口；Project读取返回已配置主仓库。

DEV-03已进入owner准备与状态流转：不完整backlog和缺仓库code票拒绝prepare，前置阻塞的来源由服务端记录；取消及重开保留理由和历史，重开依赖仅提示已完成下游而不回滚。真实浏览器结果见[任务准备结果](../experiments/dev-03/evidence/ui-results.json)。规划AI授权、execution/ack/context完整链路及相关共享AT仍未验证，因此本票不宣称整体验收完成。

当前生产实现使用4个版本化SQLite迁移。原生Windows文件权限测试须在支持系统权限API的实际宿主执行。独立review发现的问题已有HTTP/浏览器回归；分类review剩余部分因reviewer使用额度限制未完成，不能称为全量独立审查通过。

## Spec 修订阶段

DEV-04已加入migration 5、Spec草稿、显式发布、不可变历史、LF/UTF-8 SHA-256、最多五个同项目引用及未完成引用归档保护。5项实际浏览器场景见[Spec结果](../experiments/dev-04/evidence/ui-results.json)。新发布仅提示相关活跃任务重核上下文；中文文本导入原样保留草稿，发布换行规范化为LF。实际来源文件注册与AI规划/执行集成仍未验收。本阶段4组浏览器场景累计38项；对应测试结果是软件证据，文档结构检查不替代它们。

## Instructions 权威原件阶段

DEV-05已实现每项目唯一原件、owner草稿与显式发布、不可变历史、LF及确切UTF-8 hash、活跃context定向失效，新增migration 6。3项[真实界面与重启场景](../experiments/dev-05/evidence/ui-results.json)通过。读取与复制不生成ack；逐session核对、授权AI拒绝发布仍待真实身份模块，不能据此称整票完成。

## 独立session与规划授权阶段

DEV-06已接入Agent停启、一次性token、轮换/撤销/过期、DPAPI保护HMAC密钥、项目读取隔离和分agent限流。每条session使用独立派生凭据，服务端绑定父token与project/session；父token撤销即时阻断全部派生身份。获授权session可维护规划定义并记录理由、来源ETag及真实身份；不能改授权、归属、归档或Instructions。逐session的Instructions确认仅显式写入，新发布后显示旧确认待核对。

[8项界面/多session与重启证据](../experiments/dev-06/evidence/ui-results.json)、[4项原生运行时证据](../experiments/dev-06/evidence/runtime-results.json)。独立审查发现的草稿泄漏、事务授权时序、秘密关闭阻塞、签发草稿卡死、理由缺失和并发密钥竞争均有针对性失败先行测试与修复。数据库已进到migration 9；缺少历史已发布标题时不拿私有标题回填。真实provider连接、认领和执行完成链路仍未接通，能力保持关闭。

## 祖先上下文与不可变版本快照

DEV-07已实现完整祖先约束、仅已发布来源、不可变快照与changes、Unicode码点/UTF-8确定hash及跨Python fixture。私有草稿、无关发布和仓库别名重排不误触发上下文变化；真实仓库配置变化会更新签名。按协议上限512KiB拒绝超限且列出可拆分对象；弱/列表/通配条件读取不写snapshot或ack。8项[真实界面与重启证据](../experiments/dev-07/evidence/ui-results.json)已通过，刷新失败清空旧预览，401进入锁定。数据库已进到migration 10。实际execution ack、start与完成成果仍在后续实现范围。

## 工具核对与原子执行归属

DEV-26 保存固定工具要求、不可变历史、来源明确的逐session版本/hash/认证报告与可撤销同步授权；7项真实界面场景通过。当前无原生同步器，安装/OAuth成功为not_run，显式尝试保留unsupported缺口。DEV-08 实现单事务claim/start/执行ack、持久化目录互斥、owner指派与原子停止拆分；6项真实HTTP/浏览器场景（含20次竞争和实际重启）通过。8项API业务测试覆盖故障回滚、session隔离、工具缺口、代码基线及停用Agent后的owner恢复。数据库进到migration13。依赖成果commit核对等待DEV10真实completion记录；不会伪造完成依据。

## 2026-12-02 生命周期、成果与交付来源

DEV-09已取得11项真实场景证据；进展/阻塞/确认/恢复/交接/停止保持归属与epoch，10秒普通HTTP刷新不调用模型。DEV-10有9项API与6项真实HTTP/浏览器/Git证据，叶子与父卡均有保存证据后的故障回滚，独立验收与重开历史保留，verified bundles保留实际成果提交及祖先关系。DEV-11有5项API与14项真实来源场景，已结束session补报使用独立凭据、owner确认/撤销/拒绝重开与新成果隔离均验证。受控本地HTTP预览已实际启动/检查/关闭，未收到owner cookie，不能等同远程生产部署。数据库进到migration17；provider连接仍unbound/unknown，生产发行包与干净机验收不由这些证据替代。
