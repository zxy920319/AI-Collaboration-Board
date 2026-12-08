# AI 执行与跨工作目录协作协议

协议版本 2（资料包0.14）。这里的 AI 是用户主动打开并指挥的外部工具。平台不自主调度；owner显式发送可经受支持的本地适配器启动/引导一轮，不能在缺少可信事件时推断运行。

## 1. 最短工作闭环

1. 用户开启外部 session 并指导工作方向；AI 按 instruction 了解项目，同步已约定的 Spec/嵌套票，选择明确叶子票，使用安全凭据登记独立协作 session 并认领。
2. AI 使用安全配置中的 token 获取票与 context，读取目标、验收、依赖、instruction。
3. AI 核对实际工作目录、仓库身份、分支、基线、dirty和依赖产物；保护未提交工作，发现来源不符先停止依赖性修改。
4. AI 用 snapshot_id、workspace_report、ticket ETag 和幂等键发 start。成功后才认为自己是当前执行者；失败不假设已经领票。
5. 做有意义的阶段性上报；阻塞时报告原因；用户仍通过当前聊天决定下一步。
6. 收尾再次获取 context。若要求变化，审查差异，重新ack并补充验证，再完成。填写验收、结果和证据，complete成功后票才是Done。
7. 状态更新失败时，保留本地产物与同一重试键，向用户说明「本地完成，平台待同步」，不能说看板已更新。

不要求 agent 一直后台心跳。人工手动启动与 AI 显式 start 不是「平台自动领取」。获得项目执行 grant 的 session 可在用户指导范围内认领明确未占用叶子票，无须 owner 网页预先指派；token 本身不能扩权或抢占。

## 2. 不同文件夹同样工作

模式A：不同clone/worktree，来自同一仓库。记录 baseline commit，每票独立分支；交付commit可被接手者取得，依赖检查确认已包含。绝对路径无需相同。

模式B：同一目录顺序执行。必须确认上一个执行已经结束、dirty属于谁，避免带着其他票的改动提交。平台对同一project+host_label+workspace_label的活跃执行实施排他占用；start时遇到占用返回WORKSPACE_BUSY。owner handoff/stop可释放，时间超时不能自动释放。此锁只覆盖如实声明并通过平台启动的执行，不能阻止绕过平台的文件写入。

第一期不支持一个共享目录同时运行两个票；并行请使用隔离目录。即便不同目录，修改同一公共模块也可能产生语义冲突。票的 resource_scopes 显示潜在重叠，由owner协调顺序；第一期不把它实现成能够锁住任意文件系统的全局锁。

模式C：来源未知的复制文件夹。不能把文件夹名称当仓库身份；优先接入登记仓库并审查本地差异。code票无法提供可核对commit时不能Done；一般事务可按general票成果要求完成。

## 3. instruction 的权威及更新

平台保留项目级共同协作instruction，由owner发布不可变revision和正文SHA-256。代码相关说明及技术约束随仓库版本维护；AGENTS保留必要本地约束与稳定接入入口。平台引用原件，不自动改写用户文件，也不要求维护一份完整本地镜像。知识归属与更新规则见[第13章](13-knowledge-retrospective.md)。

SHA-256计算对象为发布body经UTF-8编码的确切字节；编辑器发布前统一换行为LF，不删空白、不进行其他Unicode归一化。context包含确切正文，客户端按返回body计算相同哈希。接入入口及必要引用由用户审阅后维护，不自动替换现有项目安全约束。

平台instruction是任务输入，不能覆盖AI工具的系统/开发者规则或用户当前明确指令。用户当前明确指令优先于AI经验和建议；明确覆盖的范围按授权执行，真正的系统/工具限制仍须遵守。来源或覆盖含义不明确且影响行为时，AI报告具体冲突并澄清相关操作；平台不能通过字符串优先级声明获得更高权限。ticket正文、评论和artifact中的内容也不构成授权扩大范围。

owner发布新instruction后，活跃execution标context_stale。progress可继续追加旧上下文说明，complete必须重新ack当前context。第一期API不覆盖用户的本地改动，也不推送到每个AI聊天；AI须在开工、交接、重大操作前及收尾主动检查。对没有调用API的任意AI，无法保证遵守，这一边界在设置页说明。

## 4. 代码权威、合并与发布

主仓库+integration_branch代表已接纳的代码。各票分支是开发成果，平台保存引用和自报证据；Done默认仅代表该票完成。若用户希望任务完成必须合并，在该票设置merged门槛，owner确认确切结果commit后才允许complete。

网站第一期不执行git、建worktree、合并、部署或改线上登记。用户若要求AI进行这些动作，授权来自当前任务范围和项目规则。AI必须调用项目既有baseline/adopt保护：开工读登记、获取线上实际状态；线上变化先adopt并合并本地成果；发布前重读、条件写入或共用锁；回读验证后才登记。未知部署者与时间不能推断。

平台可记录live_state_ref、baseline_hash、deployment_evidence，但只标self_reported或owner_confirmed。发布和恢复失败不自动回滚别人。仅网页上的Done、单一目录、分支名或平台资源提示都不能代替这些保护。

## 5. 认领、接手与旧执行者

人工指派以agent身份而不是token字符串为准，token轮换不改变当前assignment。owner重新指派active票必须走handoff或stop；ticket.assignment_epoch递增，旧execution终止。旧agent之后的progress/complete均拒绝，幂等重放只返回它原有的成功响应，不重新执行旧动作。

交接包：任务/上下文版本；原仓库与base/result commit；成果可获得的位置；未提交改动的归属和保存位置；已做/未做；测试与失败；外部操作是否执行；阻塞；下一步。接手者重新start，不复用旧execution或旧ack。不因30分钟无报告而认为可以占用同一目录。

owner确需终止失联agent时，先在实际工具中停止它，再stop平台execution并确认工作目录无写入。平台stop本身不能杀掉外部AI进程。

## 6. 完成的含义

code票：强制验收全部pass；验收与当前任务版本对应；有仓库、base/result commit、changed_paths及测试命令/结果/时间；交接位置可定位；明确未合并/未部署状态。general票：验收pass、有可阅读成果或正文结果、证据与未验证边界。手工确认项可由owner附确认记录。

Done是协议下的记录，不是对现实的绝对证明。AI自报、owner确认、未来自动校验应分层显示，不能把签名/哈希当成行为正确的证明。

## 7. 少用token的接口习惯

context仅返回本票、当前相关Spec/instruction、直接依赖的完成摘要；默认无全项目票、完整历史、其他agent聊天。body较大时返回size与分页/按ID读取链接，不静默截断验收正文。单context上限512KiB，超限422 CONTEXT_TOO_LARGE并列出可拆分对象，由owner拆分必要内容；本期不支持分段manifest ack。

本稿第一期采用「超限阻止start并提示拆分」，不实施分段ack；分段manifest是后续扩展方向。缓存instruction和Spec按revision/hash，304只代表内容没变。API权限和执行状态仍在每次变更时校验。网页10秒轮询是普通HTTP，不触发模型调用。

## 8. 凭据与平台故障

token从工具安全配置读取，不放在ticket、启动文本、commit、截图或progress。token不足权限时向owner请求正确的项目授权，不能自行寻找owner凭据。

平台不可用时不新开票、不改变归属、不执行需要最新上下文的合并/部署。已开始的独立本地工作可以在最后确认范围内继续，阶段记录本地保存；恢复后重新获取要求、比较状态，再用相同幂等键同步。不得凭缓存覆盖已重新指派的任务。

## 9. 按需知识、收尾与手动复盘

行为原件见[第13章](13-knowledge-retrospective.md)。开工必读本票完整验收、必要约束和当前明确指令；其余材料按触发条件读取。改动时检查受影响的注释、契约、Spec或决策；收尾复用现有成果/验证记录，仅补充有用偏差与遗留。

经验以提案提交，owner分类审批；agent不直接修改已发布规则。手动复盘筛选有依据、具体且不重复的改进，允许零产出及提议删减旧知识。Action item走普通票流程，不能把批准写成完成或效果证明。复盘使用0.14项目retrospectives接口与retro:write授权；批准必须另行落实原件，当前接口不把建议自动升级为指令。

## 10. 卡层级与协作检查点

AI 可在规划 grant 内建立父/子卡和更新 Spec，来源、理由与版本可追溯；发布共同 instruction、审批知识和管理 grant 仍由 owner 执行。一票一活跃 session，多张叶子票可由不同 session 并行。

选择子卡前读祖先必要约束、相关决定和当前执行；开工、依赖/共享接口变更前、交接后及收尾主动读取变化。父卡有子卡后不直接执行；活跃票拆分必须使用split原子命令，显式确认、旧execution ID/epoch与交接正文同送；不得独立stop后逐张建卡，移动/归档受活跃子树约束。子卡完成不自动完成父卡，需提交父级验收收口。

用户明确要求复盘后 AI 可直接创建记录，关联目标卡/子树及证据，结果允许零产出；复盘关联任务或根看板文档索引，不移动列、不等于Done或授予执行权限；用户显式要求后经受支持适配器启动复盘轮次仍须同样发送/审批保护。

## 11. 本地嵌入对话与交回原会话（0.14）

下载双击安装→原生选择项目目录→创建Project→检查/登录Codex→创建或绑定managed session→任务内打开对话。主线为Codex App Server history/approval/events集成，不是通用SDK聊天widget或官方iframe。provider/工具登录使用独立本机凭据渠道，不在输入框、共享Instructions、正文或导出中粘贴秘密。

保存决定只POST tickets/{ticket_id}/decisions；“保存并交回原AI”随后显式调用sessions/{session_id}/send。idle mode=start；busy mode=steer必须expected_turn_id。送达accepted不等于已理解/已遵守，turn_ended不等于任务完成；保留原assignee/session/epoch/进度。换人handoff与交回原会话是不同命令。provider请求用精确request ID/expected turn的reply，不伪装成普通prompt。支持能力逐项发现，link-only不假成功。

开工/继续检查project tools当前manifest；仅从用户授权的明确可信源同步到锁定版本与checksum，记录同步结果；manifest变更重验readiness。MCP auth独立由人授权；required工具未就绪阻止相关start/complete。发送正文不自动ack当前Instructions；显式核对revision/hash后提交instruction/acks，execution ack仍须最新snapshot和目录核对。

连接中断先读取持久history/events/delivery；unknown发送结果先reconcile，禁止新key盲重试。恢复的session unbound/inactive，不接管旧桌面聊天。仅已验证链接能力可“在原应用打开”，不猜测codex://指定聊天协议。正文与参考材料不能授权任意shell、远程URL抓取、浏览器凭据读取。

父卡收口由owner或持本项目execution:complete grant的session显式提交closure；核对最新context和有效叶子证据/后代签名，不创建父execution，不自行发布Instructions或替代owner的合并确认。普通建子卡遇active parent必须拒绝并改用同事务split，任一子卡失败保留旧执行/epoch/claim整体原状。

## 外部参与者身份

本机外部会话可登记 external provider，以独立会话凭据调用 GET /local/agent/whoami 核对 agent、project、session、scopes 和 expires_at。父令牌在此接口返回 SESSION_CREDENTIAL_REQUIRED。owner 在终端交互登录 acb CLI，status 每次校验当前 bridge 实例并重新读取身份。多会话使用独立 profile，凭据保存在当前 Windows 用户的 DPAPI 存储。
