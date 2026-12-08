# DEV26 原生静态工具同步验收记录

日期：2026-12-07，Europe/London。依据FR109/AT073和用户已确认的“逐项授权固定来源与SHA256”。这是新增源码的有界验收，不更改已安装试用包4dbd65f6的证据身份。

## 已实现边界

owner在同步或项目授权弹窗逐项选择entry，并可查看当时的version/source/SHA256。清单本身不是安装许可。支持1MiB内静态单文件SKILL.md（有限、无歧义的name/description标量）和无凭据HTTP MCP定义；公开HTTPS固定对象或当前session实际目录grant内file来源。不同项目/版本的校验缓存独立。npm/pip/shell/stdio安装器、任意依赖/钩子及全局配置覆盖不执行。

实际Codex0.172.0协议证据决定采用产品私有项目版本缓存，以及每session独立的生成静态容器。模型只读该确切容器；数据库、认证目录和其他项目缓存仍拒绝。源工作目录可以只读授权，不需要为同步扩大其写权限。原决策草案中“写入工作目录的工具位置”的实现假设由此替换，来源信任仍由owner逐项确定。

新thread在创建时选择稳定容器；空闲thread显式unsubscribe、等closed后resume原ID刷新。busy/待审批不卸载。异步准备后、原生dispatch前和成功入账前都验证当前选择与固定字节。旧thread没有selectedCapabilityRoots时，协议不支持补加Skill根；返回明确错误，保留历史，不静默创建空thread。

迁移28新增原生意图与thread根绑定，并前向保留旧报告/旧迁移校验。I/O前保存意图，发布结果未知时同key或新key均不重新执行。GET项目历史/原意图保留原条目；只读reconcile仅检查原pin缓存。启动将遗留saved/downloading/published隔离为unknown。物理恢复保留inactive原意图、清除根绑定；逻辑包排除机器本地行动权限而保留最终ToolSync历史DTO。

MCP由仅原生持有随机capability的loopback出站桥代理；每次交换验证全部DNS答案、固定IP、TLS主机名及peer，拒绝重定向，剥离Cookie/Authorization，仅转发有限协议头，限制1MiB请求、16MiB响应、30秒。超限或中断不能被结束为成功截断流。OAuth定义可以同步到缓存，但当前不会连接或代为登录，明确为auth_required；没有复用或复制用户凭据。

## AT073 子场景和证据

| 子场景 | 结果 | 证据 |
|---|---|---|
| 双项目/双版本隔离；历史pin不被升级覆盖；被修改的缓存与junction拒绝 | pass | apps/api/test/native-tool-cache.test.ts；native-sync/cache-green.log |
| HTTPS全部DNS/peer/TLS、私网/混合答案、重定向、凭据、hash/格式/字节限制 | pass | tool-source.test.ts；source/network/stream/review-yaml日志 |
| I/O后撤销、旧worker fencing、发布后丢结果、重开同/新key不重装、原pin只读对账 | pass | native-tool-sync.test.ts；intent/fence/restore/api/list日志 |
| 27→28迁移保留报告/审计，不可变守卫及晚失败回滚；恢复inactive | pass | native-tool-migration.test.ts；migration-green.log、restore-green.log |
| 异步权限准备期间manifest改变、撤销后空刷新、旧thread历史保护、缓存改变禁止发送 | pass | native-tool-runtime.test.ts；review-races-red/green.log |
| 待OAuth与可选缺口分别显示，无全局假阻塞 | pass（受控适配器） | native-tool-runtime.test.ts；oauth-gap-green.log；不是OAuth成功 |
| 原生MCP出站私网/混合DNS、redirect、凭据剥离、撤销、capability替换、声明及流式超限、DNS超时 | pass | native-tool-egress.test.ts；egress-green/bounds-green.log |
| 固定Skill实际令牌、真实HTTP MCP工具发现、原ID升级v2、移除MCP后无残留 | pass（真实Codex0.172.0） | experiments/dev-26/evidence/native-sync/product-native.json、product-native.log；驱动verify-native-sync.ts |
| 发布后受控故障与连接丢失、服务/浏览器重开、键盘只读对账、中英切换、390px历史 | pass（真实浏览器5项） | native-sync/browser/results.json、reconciled-mobile.png；驱动verify-native-sync-ui.mjs。目录选择器注入，不冒充手动原生对话框 |
| 真正OAuth授权成功、OAuth入口实现及带凭据MCP的安全代理 | not_run / 未实现 | 不把auth_required或公开无认证MCP计为OAuth通过 |
| 新源码的独立安装/旧27数据升级、参考VM性能 | not_run | 尚未构建新候选；原试用和历史VM记录独立 |

所有native-sync路径相对于experiments/dev-26/evidence。真实provider使用此前用户完成授权的独立产品验收目录，模型请求不包含测试令牌；模型返回值来自只读Skill。没有借用当前聊天环境充当产品工具环境，也未向用户当前试用复制登录。

## 独立审查与裁决

同一独立审查代理首次发现4项Important、无Critical。每项先保留复现，再修复并复查：

1. 准备/dispatch之间的选择变化：增加dispatch和bound双重验证，受控延迟回归RED→GREEN。
2. 撤销唯一grant、空刷新复活旧报告：空选择也写missing观察，卸载清除loaded标记；实际API回归RED→GREEN。
3. 非法YAML标量：拒绝未闭合引号、仅注释/null/布尔/数字/歧义映射，保留有限合法quoted/plain字符串。
4. 原始MCP URL绕过下载网络边界：所有受支持无认证HTTP MCP改经上述受控出站桥。新增超限回归进一步发现流end可能正常结束截断200，已以failed标记和同步destroy修复；诊断日志保留实际200/16777216字节，不降低标准。

同一审查席后续确认4项均已解决，无剩余实质问题；其沙箱EACCES不能运行loopback断言，故没有冒充审查者独立跑通3项出站测试。本执行身份的已授权隔离运行3项通过。审查未修改文件，未重复真实provider或安装。

declined-to-judge逐项裁决：无关既有dirty改动继续由原票负责；全套门禁/候选安装由本执行者实际跑，不采用审查推定；非法YAML和私网连接的原生真实攻击未声称复现，采用确定性拒绝及受控网络回归；真实OAuth/任意安装器维持明确未支持边界；宿主管理员主动篡改不属于应用隔离保证；临时文档计数由契约生成器核对。没有把其中任何一项静默删除。

整票仍in_progress：上述子场景分别接收；OAuth登录流程尚未实现，后续凭据与认证成功不可由公开无认证MCP代替。本阶段完整门禁414 API/146 Web/39 Desktop、142接口/302命名schema通过（native-sync/check.log退出0）；图投影合并最终门禁415/146/39也已通过（independent-closeout/final-check.log退出0）；新候选安装结果另行补记。用户已冻结所有票范围，本轮归档后不继续实现OAuth或新功能。
