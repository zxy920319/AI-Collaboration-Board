# 独立开发与真实验收续作

基线为924f4c7加当前工作区。用户更新授权后，Agent接手真实provider与安装，只有登录、明确产品选择或不可逆私人数据操作才暂停对应部分。未提交源码通过候选内补丁、新文件和逐文件校验追溯。

## 实现与复现

1. DEV31 两个历史遗留问题先取得失败：首页跨窗口改封面后 visibility return 仍旧图；受限本地窗口的外链不可用。现首页只更新变化的封面而保留卡片/焦点；署名和预览均有精确来源复制，失败显示可复制原URL。模板4项与真实浏览器2项通过。
2. DEV24/32 产品能力元数据原来对native实现仍全部false，安装态也固定development。受控API先失败再通过；读取与语言偏好回执共用同一投影，native能力来自实际配置，安装启动器传入installer来源。
3. DEV17/32 在数据目录持有原生文件共享锁覆盖服务生存期；第二工作台启动拒绝，服务异常退出后可重新启动。复用现有原生文件锁实现，独立于provider writer和升级恢复锁。卸载清理也核对此锁，旧版正在打开的SQLite另用独占文件访问拒绝升级/清理。
4. DEV32 新增可选明确确认的数据清理入口，验证应用标记、路径与子项没有重解析链接，默认卸载保留业务数据及安装位置配置。真实重装测试发现安装配置被卸载删除，修复为保留installation.json；自动清理前额外核对目标恰为专用验收数据。验收进程的LOCALAPPDATA也指向新建临时目录。真实个人默认应用目录不存在，没有进入该目录的清理流程。
5. DEV32 程序回退先校验旧包身份与全部已列文件，再原子切换版本指针。保留现有业务数据；已升级的数据仍受既有schema拒绝与隔离恢复规则约束。测试没有把程序回退等同于数据库降级。
6. DEV24 真实审批发现固定App Server使用environmentId=local并附带可选execpolicy建议，旧代码因此禁用approve_once。回归先失败再修复。仅识别该本机标记，忽略可选规则建议并仍只回传decision=accept；远程环境、额外权限、网络授权、没有单次accept及异常建议格式继续拒绝。真实新turn仍再次请求审批，未应用长期规则。

## 真实provider证据

专用产品目录通过用户设备授权。目录选择使用受控回调返回新建验收工作目录，transport、App Server、模型与系统隔离证明都是真实实现。没有读取或复制桌面凭据。

- 真实认证/隔离scope证明/受管thread绑定、模型短回复及任务状态仍todo。
- 重启续接原thread、busy steer及错误expected turn拒绝。
- 原生command approval与request_user_input都收到并按原request回答。仅批准专用目录中指定Write-Output固定文本命令；2个请求合计仅2次真实transport.reply，同键重放和新键重复均没有再次写出。
- 第二真实writer竞争专用home被拒绝，原writer关闭后新writer可获取。
- 在真实turn/start返回回执后受控丢弃该回执，状态变unknown；同键/新键重复没有追加turn/start。关闭API与SQLite重开保留原决定和unknown，只读对账真实历史后变accepted。该故障包含真实provider效果与受控回执丢失，不能称为现场物理断网。

对应文件为 experiments/dev-24/evidence/live-product-2026-12-07.json、live-replies-2026-12-07.json、live-steer-2026-12-07.json、live-singlewriter-2026-12-07.json及experiments/dev-25/evidence/real-unknown-2026-12-07.json。

## 真实安装证据

真实完整候选文件安装到独立目录，由安装后的随包Node启动实际服务/浏览器并创建项目。运行时升级被拒绝；损坏包暂存失败保持原版本；正常升级后原项目保留，installer及native能力信息正确；程序回退后仍读原项目；默认卸载保留数据；重新安装仍读原项目；显式清理仅删除专用标记数据。证据为experiments/dev-32/evidence/installed-lifecycle-2026-12-07.json。

这是当前Windows机器上的隔离目录验收。默认OS安装位置、干净独立机器、可见双击入口、真实辅助技术及参考硬件性能仍各自未验收。没有宣称整票或发布完成。

## Standards 审查

独立审查确认两项P2：审批历史轮询重建DOM导致分页按钮焦点丢失；安装在提交版本指针前失败后，同包重试受已存在目录阻挡。分别以真实浏览器焦点复现与文件系统提交阻断取得RED，再修复并取得GREEN。轮询数据未变时不重画；同包暂存目录完整校验后可继续提交。证据为tmp/history-focus-red.log、tmp/history-focus-final.log、tmp/install-retry-red.log、tmp/install-retry-green.log。

## Spec 审查

独立spec审查未确认新的必修问题。可选建议指出显式清理所选业务数据并不清理同级浏览器缓存；已在确认提示和PACKAGE.md明确范围，未扩大删除范围。

## 执行者补充

审查后补上reply-history严格OpenAPI/runtime响应schema及原操作、原问题、原request/thread/turn与本地写出证据；真实已保存provider记录通过只读接口复核，未启动provider。新增真实native进程崩溃验收：旧待审批失效、旧请求零写出、重连续接同一thread，不新建thread或自动把任务Done。首页封面轮询的503故障保留原图、提示离线并可恢复。

最终完整回归、最终候选与干净VM结果另按实际执行补记。当前源码未发布，生产签名、公开官网/下载及发布渠道需单独确认。

## 最终候选本机复测

完整命令npm run check在普通执行环境退出0：375 API、138 Web、33 Desktop，类型/构建/文档/138操作与296命名schema检查通过。受限沙箱的首次失败包含SQLite恢复子目录访问和junction创建限制；同一测试普通权限通过，未为此修改产品逻辑。完整成功日志持久保存在experiments/dev-32/evidence/final-check-2026-12-07.log。

最终候选为0.1.0-candidate.924f4c7.dirty-2c6b2d9a，清单SHA256 abde1573d00ca4b5a544758c501f5d0af40ef1c9b3e23ff4de329473848725a0。安装后的随包Node完成6项浏览器检查；完整真实生命周期8项通过，保留原project与第一张task ID。最终ZIP及全部3,066个分发文件、373个源码快照校验通过；精确ZIP身份见final-package-2026-12-07.json。没有推送、发布或签名。

## 规模复测与候选替换

安装态目标规模复测真实复现BACKUP_GRAPH_LIMIT：10万票+2万分类超过旧默认10万顶点预算。专项先RED再GREEN，将预算明确覆盖12万顶点，120001仍拒绝，边/循环/损坏校验不变。相关8测试通过；完整376 API/138 Web/33 Desktop与类型/构建/契约通过。

新候选3703fa28的清单SHA256为1b3c3bf244e2505fc0463002d6c4731358a0cf5b33de4fdf8e6b73bdbbc9facd，取代旧2c6b2d9a作为最终VM输入。新包6项真实浏览器和8项安装生命周期重跑通过。10万票/2万分类实际重开与负载已通过功能断言；本机读p95 304ms、写15ms、并发读388ms/写434ms，首屏2567ms略超2500ms目标，未标记全性能目标通过。

9组既有核心浏览器命令成功，累计100个通过场景，另DEV24的6个业务场景通过但临时文件删除超时，整命令不计pass。旧脚本的英文列名、无编辑草稿隐式冲突、ISO日期假设及ALTER RENAME回改DDL均经确认后修正；产品行为未为旧断言退回。原历史证据逐字节恢复，新结果与初始失败分开保留于experiments/dev-32/evidence/core-regression*。清理诊断只剩fs rimraf重试计时器、没有验证进程的子进程；专用SQLite独占打开成功，没有共享锁。未据此虚报全部脚本退出成功。

原生目录选择器补测：调用安装包真实picker，先在Session0、后以限时当前用户Interactive/Limited任务在Session1运行；窗口接口未返回可安全定位的文件夹对话框，因此未发送任何UI输入，结果not_run。专用探针和计划任务已关闭。没有据此推断产品缺陷，也没有把受控路径回调提升成真实选择器通过。证据native-directory-picker-2026-12-07.json。

## 领域流程复测与完成表单修复

另跑DEV02/03/05/06/07/08/09/10/11/27既有真实浏览器脚本，先保留10/11失败：代码完成的test_result原生option缺value，翻译标签被当作提交值，不能选pass。新增中英枚举回归先RED；固定value而保留译文标签后4项视图测试GREEN，DEV10/11真实Git成果与来源确认流程分别6/14项通过。完整376 API/139 Web/33 Desktop与类型/构建/契约通过。不是旧脚本迁就新界面，确为产品表单修复。现代Web forms指南已检索并完整读取；沿用原生select与可访问label，不降低API枚举校验，遵守“Server-side validation is for Security”。没有引入新交互或依赖。

DEV13与DEV25分别完成票据职责的逐项证据接收，状态done；对应接收单为2026-12-07-dev13-acceptance.md和2026-12-07-dev25-acceptance.md。共享AT的其他票责任及产品发布保持开放。


## 独立VM与最终分发复核

官方Windows11 Enterprise Evaluation ISO已校验，真实非管理员普通用户正常安装与保数据重装通过。搜索/首屏修复新增结构索引、可见摘要补载和有界SQLite读取映射，独立审查发现的翻页竞争已实际浏览器RED/GREEN修复；后续映射审查无新问题。385 API/143 Web/33 Desktop及139操作/298schema通过。参考VM项目两窗口1435/1327ms、首次中文检索487ms，原生完整冷启动10863ms仍留差距。

DEV04逐项接收后，当前5done/27in_progress/0planned。旧审计逐项复核在2026-12-07-audit-triage.md，孙卡及零产出条件对照当前规范，不照旧推断改语义；14项定向复现通过。

中间候选dbd1d389曾完成本机隔离检查，现已由最终4dbd65f6取代。程序/安装器/依赖/资产与已验VM的4f6008a4逐字节相同；最终ZIP重新VM复核仍not_run，VHD/官方介质及既有成功结果保留。

最终分发源补齐旧文档审计fixture数量回归后冻结；4dbd65f6归档内Python10项通过，3079个实际安装文件及6浏览器检查再次通过。应用/安装器/依赖/资产与已验参考VM的4f6008a4全部字节一致。最新身份以包外候选复核文档为准。

用户随后明确选择先本机试用。延迟启动的VM助手已处理关机，于17:45:02 UTC报告stopped，无需继续UAC。最终候选已安装至真实当前用户默认程序目录，并于17:48:40 UTC在桌面Session1启动安装后的服务及Edge；保留独立的新用户数据目录，不导入测试夹具或凭据。安装证据为experiments/dev-32/evidence/local-trial-installation-2026-12-07.json。手动最终用户试跑仍待反馈，公开发布与签名暂不推进；未提交、推送或公开产物。
