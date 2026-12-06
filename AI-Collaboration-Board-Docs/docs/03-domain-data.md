# 领域模型与数据约束（0.14）

这是正式开发的版本化领域基线，取代旧0.9单票/0.13待契约化描述。单用户本地安装、项目首页、三列看板及嵌入Codex对话是已确认要求；当前实现采用Fastify、SQLite与打包Node本地bridge，已有业务模块、版本化迁移和局部测试；逐票证据见实施进度。这里规定领域约束，不代表迁移、真实provider、安装与整体验收全部完成。

## 1. 权威、身份与类型

本机只有一个有效owner和一个workspace，Project是独立管理域；不要求云账号。Principal为稳定审计身份，Agent为可授权工具身份，CollaborationSession为独立对话绑定；一个Agent可有多个session，身份不能替代thread。Node仅是可选目录，不是子卡。Ticket可含parent_ticket_id并形成子看板。Instructions是平台项目原件、owner发布不可变revision；Spec是目标/验收原件，可从外部文本导入草稿并保留来源。References只是资料入口；复盘必须落实到相应原件后才可能生效，不能成为竞争要求。

所有ID为UUID，服务器时间为UTC；SQLite时间以规范ISO 8601文本保存，布尔为受CHECK约束整数，JSON经严格schema校验，不依赖SQLite提供PostgreSQL类型。Instructions/Spec显式发布时将发布正文规范为LF，revision摘要覆盖该正文的确切UTF-8；草稿、导入原件及复盘历史按各自来源契约保留，不统一改写原始字节。Context签名另按规定的规范JSON计算，不能混用摘要。非秘密数据可导出；凭据单独存OS凭据库/受限本机secret文件。所有项目引用同项目；路径字符串不授予文件权限。

## 2. 持久实体与约束

字段精确类型、必填和枚举见OpenAPI schemas；下表指定逻辑关系、内部约束和事务。物理拆表不得丢失约束。

| 实体 | 字段/内部关系 | 不变量 |
|---|---|---|
| workspace / principal / owner | id, name, timezone; principal kind, historical_only | 单有效owner；恢复历史principal不能登录 |
| owner_session / api_token / project_grant | cookie_hash, csrf_secret, expiry/revocation; agent_id, token_hash; project_id, scopes | 秘密不入业务正文/导出；撤销立即生效；grant不能由agent修改 |
| directory_grant | id, display_label, access, revoked；内部canonical_root | 原生目录选择产生权限；真实路径不经任意API参数授权；路径穿越/符号链接越界拒绝 |
| project / repository / node | Project/Repository/Node schema；repository.configuration_revision | workspace内project.key唯一不变；节点同项目无环深度≤8；主仓库最多一个 |
| ticket / ticket_dependency | Ticket schema；depends_on_id, number | parent_ticket_id同项目无环深度≤8；同项目number唯一；依赖无环；叶子才可执行 |
| instruction / revision / ack | InstructionDocument/Revision/InstructionAck | 每项目唯一原件；owner发布；ack仅显式session+revision+sha256匹配时写入，不因发送或阅读自动确认 |
| spec / spec_revision | SpecDocument/Revision；source_reference_id, language | 草稿与发布分开；旧revision不可变；计划grant可写草稿不能发布共同Instructions |
| collaboration_session | CollaborationSession；agent/project/thread/directory绑定 | managed独占单写者；external_import先只读待验证；link_only不能假发送；恢复一律unbound且inactive |
| execution / workspace_claim | Execution；snapshot/base/acked_at；project+host+workspace | 每叶子票最多一个active；claim filesystem活跃唯一；停机/超时不自动释放业务归属 |
| context / execution_ack | ContextSnapshot；execution_id, workspace_report, acknowledged_at | schema_version=2；不可变；开工与完成校验当前签名和epoch；签名正文可重放 |
| completion / artifact / delivery_report / confirmation | 完成验收结果、Result、ArtifactRef；精确execution/commit关联 | 完成历史不可变；自报与owner确认分开；不自动抓取或验证仓库 |
| decision / delivery | Decision/Delivery；发送命令hash、幂等键 | 先保存决定再显式发送；送达状态独立runtime与任务state；未知结果不能盲目再发 |
| provider_request / session_event / message | ProviderRequest/SessionEvent/Message | 请求绑定provider_request_id+thread_id+turn_id；本机sequence持久递增；事件去重；观察不是完成 |
| tool_manifest / readiness | ToolManifest/ToolReadiness及同步记录 | manifest revision/hash不可变历史；版本/来源/checksum锁定；认证与安装、就绪分别表达 |
| reference / attachment | Reference/Attachment；受限内部存储（当前SQLite BLOB） | 元数据引用不抓URL；附件只允许解码成功JPG/PNG/WebP ≤10MiB，不保存用户任意目标路径 |
| retrospective / action_link | Retrospective；(retro_id,action_key,ticket_id) | ticket或board范围；根文档索引回指原工作；不作第四列；action_key唯一避免重复建票；零产出合法 |
| parent_closure | Closure；acceptance_results, descendant_signature | 显式收口，后代变化失效；不是由最后子票完成自动Done |
| event / idempotency | ActivityEvent；actor+规范路径+key/body_sha256、响应 | 业务变更/事件/幂等结果同事务；仅追加；项目序列按提交顺序，不由时间戳猜顺序 |

项目首页只显示项目卡，点击后进入To do/In progress/Done；board_column是投影而非可自由写字段：backlog/todo/未启动blocked→todo，active/其blocked→in_progress，done→done；cancelled默认隐藏可筛选。Attention只是关注原因，不移动列。拖拽只在同列表重排。

认领：经project claim授权的独立session原子检查未指派叶子、依赖、最新context、epoch，绑定assignee agent+session；不抢占已有owner。无active执行可release本人认领，递增epoch；active换人必须owner stop/handoff。计划grant可创建Spec草稿/任务/子任务，不能改变别人的归属、降低验收掩盖失败或自行扩大授权。

父卡含子卡后不直接start/complete。active叶子拆分使用同一原子命令和SQLite事务：显式确认stop并保存交接、结束旧execution、递增epoch、建立子卡；任何一步失败全部回滚，不能先单独提交stop再要求用户手工建卡。parent_closure需要全部有效叶子done、无阻塞依赖/active执行、当前验收通过和服务端重算后代签名；同事务parent→done。增删/移动/重开/改验收或依赖使祖先closure_valid=false，已done父回todo并追加失效原因，历史closure保留；后代不能在祖先收口后悄悄变更仍保留有效Done。祖先必要定义纳入context。

## 3. 版本的不同含义

row_version：对象每次持久修改递增，用于 ETag 防止旧表单覆盖。task_version：任务目标、范围、验收、Spec引用、依赖或完成门槛变化递增；progress 和状态变化不使任务定义失效。instruction_revision、spec_revision：各自发布序列。assignment_epoch：重新指派/停止/接手时递增，用于拒绝旧执行者。Git commit：代码身份，不能用 row_version 替代。

所有 task_version 变更同时增加 row_version，产生 context_invalidated 事件。上下文有效签名还包含最新 instruction revision、当前引用 Spec revisions、当前依赖完成记录 IDs。新依赖成果或完成记录变化使未结束 execution 重新核对；历史完成快照不重写。

## 4. 状态机

```mermaid
stateDiagram-v2
    [*] --> backlog
    backlog --> todo: owner准备完成
    todo --> in_progress: 已指派执行者start
    todo --> blocked: owner记录前置阻塞
    in_progress --> blocked: 当前执行者block
    blocked --> in_progress: 同执行者解除执行阻塞
    blocked --> todo: owner解除待办阻塞
    in_progress --> done: complete校验通过
    in_progress --> todo: owner停止或交接
    blocked --> todo: owner停止或交接
    backlog --> cancelled: owner取消
    todo --> cancelled: owner取消
    in_progress --> cancelled: owner取消并结束执行
    blocked --> cancelled: owner取消并结束执行
    done --> todo: owner说明原因重开
    cancelled --> todo: owner说明原因重开
```

done 不能直接 start；先 reopen。blocked 的 resume_to 由进入 blocked 的来源记录，不能由客户端任意填写。backlog 的阻塞使用标签/说明，先整理成 todo 才进入正式 blocked。除归档外，done 不直接转 cancelled；如确有需要先 reopen，再取消，保留历史。

execution.state 为 active/completed/handed_off/stopped/cancelled。blocked 不结束 active execution。任何结束态都不可再接受 progress/complete；更正通过 owner 追加事件与重新打开。

## 5. start 与 complete 事务

start：认证和项目授权 → 锁 ticket → 检查 If-Match → 验证人工指派、assignment_epoch、todo、依赖done、已发布指令/Spec、来源声明、最新 context_ack → 创建 execution 并绑定快照/ack → 票转 in_progress → 同事务写 event 与幂等结果 → 提交。

start 使用未绑定 execution 的预先获取 snapshot_id；服务端在事务内重新计算其签名，过期则拒绝，不以客户端声称一致为准。

complete：先认证并校验当前项目授权 → 检查幂等历史 → 锁 ticket 与 execution → 检查 ETag、活跃执行、epoch、当前上下文、依赖与强制验收 → 若 completion_gate=merged 检查 owner 针对此 execution 的整合确认 → 保存 completion/result/artifacts → execution=completed、ticket=done → 追加 event 与幂等结果 → 提交。任何失败不产生部分Done。

merged 门槛在 complete 前允许 owner 给当前 execution 登记 confirmed_merged，证据绑定确切 result_commit；complete 的 result_commit 必须一致。默认 work_completed 完成后，后续确认绑定 completion_id。两种确认都不可被重用到新的 execution。

## 6. 聚合、排序和归档

完成率=选定范围内未归档且state!=cancelled的done叶子票数/有效叶子票数。Node 本身和 Spec 不计数。同一票在祖先范围只计一次。归档父级视同其后代从默认范围排除；历史查询可 include_archived=true。

position 采用带间隔的整数，排序时在 project 事务锁内重排目标列表并增加受影响行版本。列表按 node_id+state 分组；跨后代聚合、过滤或搜索状态下不允许持久拖拽排序，以免排序含义不明确。

Ticket move 到另一个 Node 必须由 owner 且无活跃 execution，不能跨 project。Spec 和依赖仍保持同项目；移动前显示影响但不自动替换 Spec。

## 7. 仓库与成果约束

canonical_url 保存去凭据的仓库 URL，协议别名通过 owner 显式登记，如 SSH 与 HTTPS 同仓库。不能仅比较目录名，也不能任意删去路径的大小写和 .git 后缀后假称等价；优先 provider_repo_id，否则使用 owner 认可的别名。

Git OID 验证允许 40或64位十六进制，视所用对象格式；接口字段不强制叫 sha1。第一期仅校验格式、身份引用和声明一致，不自动访问仓库确认对象存在、分支包含关系或测试真的运行。来源层级为 self_reported/owner_confirmed，未接入核实器不得出现 machine_verified。

code 票若依赖 code 票，workspace_report 必须报告 dependency_checks 数组，逐个注明是否包含依赖交付，以及检查命令/证据摘要；平台能检查声明完整性，不能替本地 Git 检查背书。

## 8. Context签名的确定性

签名输入是snapshot.content语义对象，包含ticket定义/task_version/assignment_epoch、当前项目仓库配置revision、instruction、排序后的Spec修订与直接依赖completion IDs及必要成果。排除snapshot_id、created_at、request_id、ticket row_version、ETag与progress。键按Unicode码点递归排序，数组顺序在服务端固定，JSON不加空白，非ASCII保留原字符，以UTF-8字节做SHA-256；只允许安全整数，不使用浮点数。snapshot_sha256只覆盖此content，响应其他元数据不属于哈希。实现需用跨语言fixture证明相同输入一致。

## 9. 指派、归档与事件提交顺序

assignee为带类型的principal：{kind:owner|agent,id:UUID}或null；owner的users.id与其principals.id相同，agent的agents.id与其principals.id相同。登录/签发token决定actor，客户端不能伪造actor。人工指派、handoff和权限检查统一使用该模型。历史身份只可被引用，不能登录或执行。

Project、Node、Ticket及其祖先归档后禁止新start、编辑定义、发布修订和执行写入；归档前必须无active execution。归档/恢复由owner显式操作，不清除历史。已归档对象仍可授权读取、导出与查看历史。Agent token撤销、数据库恢复等必要管理操作不因项目归档而禁止。

同项目每个产生event的写事务，必须在同一SQLite BEGIN IMMEDIATE写事务内分配该project的next_event_sequence并保持写事务至提交；序号增长与事件提交在同事务中。不能用普通数据库sequence的分配顺序冒充提交顺序。领域校验顺序统一project→按ID排序ticket→execution；SQLite单写事务替代PostgreSQL行锁，不直接复制SELECT FOR UPDATE SQL；无项目的管理事件使用workspace单独计数器，不混入项目cursor。幂等重放不新建event。


## 10. 会话、发送与审批事务

Session绑定保存project、agent、thread、directory_grant、capabilities与单写者lease。managed写者由本地bridge进程持有，断连后要验证lease及provider真实turn才可重获；不能声称控制任意Codex Desktop聊天。外部导入须验证history/resume兼容及单写者协调后才启用发送；未经验证只读或链接。桌面指定thread deeplink未保证，能力为false时隐藏并说明。

保存决定：校验ticket ETag/epoch/owner/session→追加Decision(saved)与event，不释放owner、不改变任务进度。发送是独立owner显式动作：校验session ETag、ticket归属/epoch、thread/目录、当前context及未处理provider请求→事务保存Delivery(saved)与原命令hash→提交→单写者调用适配器→新事务写sending/accepted/failed/unknown及provider IDs。accepted只代表接口接受；没有自动Instruction ack或Done。provider网络不放DB事务，崩溃窗口记unknown并先对账；本机幂等不能保证provider exactly-once。

idle/start用turn/start；busy/steer必须expected_turn_id匹配，不匹配409 TURN_CHANGED；用户选“等空闲再继续”只保存决定并提示稍后显式发送，不建立后台自动发起调度队列。resume只恢复连接/历史，不隐含turn/start。provider_reply只响应指定provider request；approve_once/reject只适用于approval，answer必须精确问题ID；过期/重复已答或turn改变拒绝，不转普通聊天文本。若provider结果无法确定，Delivery unknown/reconcile_first，禁止换键再发；reconcile仅查询历史/事件。failed且确认未接受后用户才可显式重试新命令。

## 11. 工具与资源的可重放上下文

每项目ToolManifest entries固定skill/mcp、name/version/source/content_sha256/required。首次开工和每次继续比较当前manifest；revision变化使旧readiness失效并使相关context过期。可按用户已有授权，从明确可信源同步/下载到锁定版本；禁止静默追踪global latest。同步另记entry/revision、expected与observed版本/checksum、授权范围、状态/失败原因；MCP认证由人独立授权，凭据不进入manifest。

required条目缺失/版本或checksum不符/auth_required时阻止相关start/complete；非必需失败显示受限能力。下载成功、已安装、已认证、已就绪不能合并为单一布尔。References保存来源和读取条件，仅显式关联的ID进入context；不自动采集私人聊天或远程URL。UI zh-CN/en切换不翻译覆写用户正文；背景保存kind/asset/color/shade与来源，Apply原子持久化，Cancel不写。

## 12. 完整导出版本

逻辑包schema_version=2，精确ExportBundle/ExportPayload见OpenAPI；导出包括所有当前业务集合、不可变修订、完成/ack/归属历史和附件manifest，逻辑包内attachment_blobs为受限base64；大包以一致性备份目录提供，校验hash且不允许路径逃逸。manifest按collection、count、SHA-256记录；包hash是完整性校验而非签名。无密码、cookie、API/provider/MCP token、secret校验值、OS凭据、目录授权真实路径或可激活写者lease。导入空workspace并重验preview_hash，所有sessions强制unbound/inactive/writer_state=none且thread仅历史；provider请求过期、未决delivery=unknown不可自动重放。旧active execution stopped、相关票blocked待核对、清assignee/session并增epoch，释放目录claim，历史作者不改署，agent disabled并重签token。恢复从不自动接管聊天。

DEV15实施前补齐schema2的54个必填集合：除当前对象外，明确候选及其不可变修订、复盘修订、Spec导入原件、工具清单修订/环境报告、执行ack报告、turn关联、历史观察/绑定、层级/身份审计、provider effect历史、活动边界和历史工具授权。messages/session_events携session身份，不以thread猜测来源；retro_actions保留确切候选/行动键/输入hash。历史effect只包含严格输入及公开结果，不含原生receipt/connection/attempt能力；历史授权不恢复有效权利。历史幂等记录不复制原始响应，源库未存的时间/HTTP状态允许明确null，不捏造事实。workspace保留locale。导出专用历史结构去除请求default，验证不得改变原输入及其hash。格式/清单与表字段覆盖检查不是导出/恢复软件已通过的证据；真实往返及失败回退由DEV15独立验收。

导出原件与普通展示DTO分开：ExportProject携next_ticket_number，ExportTicket携active_execution_id/current_completion_id/current_closure_id，文档/引用/agent携确切row_version，Spec另携published_title，ExportRevision携change_note，ExportExecution携原session_id。ExportContextSnapshot直接保存原数据库id/ticket_id/content/sha256/created_at。ExportDecision、ExportCompletion、ExportClosure、ExportConfirmation携不可变source_sha256；其中完成证明以当前AcceptedCompletion原件为准，不使用旧草案CompletionRecord推断时间或review字段，不把派生delivery_sources/is_current复制为原始事实。assignment_history仅从确有原归属数据的审计/执行记录派生，完整原层级审计另行保留，不能捏造过去未保存的归属变化。

## 13. 活跃叶子拆分与父级收口授权

FR-094 / AT-058以POST /tickets/{ticket_id}/split为唯一活跃叶子转父卡命令。SplitRequest必须显式confirm_stop_and_split，绑定旧execution_id、epoch、当前snapshot、当前session、handoff_text和1–50个严格子定义；owner或当前执行作者session（同时持project plan:write及execution:report）才可提交。ticket ETag与幂等键覆盖整个原子命令；一个SQLite写事务验证并停止旧执行、释放claim、增epoch、清parent归属、父回todo、创建继承project/node的无归属backlog子卡及审计。任一子定义失败整笔回滚。普通TicketCreate拒绝active parent，不能绕过原子拆分；不可先提交独立stop。

MVP-FR-23父卡closure可由owner或已获本项目execution:complete授权的session提交，不创建父execution；服务端核验session真实身份和当前context，重算有效叶子完成/依赖/验收与descendant_signature。授权不包含Instructions发布或owner-only merge确认；后代变化令历史closure失效的规则不变。
