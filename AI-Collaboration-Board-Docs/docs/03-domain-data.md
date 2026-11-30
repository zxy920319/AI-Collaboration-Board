# 领域模型与数据约束

**0.13 契约缺口：** 以下表、状态图和事务为旧执行基线，不能覆盖新 MVP。当前产品要求见[第15章](15-collaboration-mvp.md)：需补 parent_ticket_id、卡层级/祖先约束、聚合收口及失效、agent/session 区分、授权规划/认领、决定和独立 Retro 放置状态。六种执行状态与四栏展示不等同。DEV-19/20 须先更新严格模型，不得照旧表直接实施。

## 1. 词汇

Workspace 是私有工作空间，不等于电脑文件夹。Project 是 RP4 等独立管理域。Node 是项目内部层级容器。Spec 是需求说明，SpecRevision 是不可变的发布正文。Ticket 是可执行验收单元。Assignment 是人工指派。Execution 是一次明确开始到完成/停止的执行尝试。ContextSnapshot 是该尝试所依据的要求。Artifact 是产物引用。Event 是追加历史。

本地 workspace_path 仅指路径字符串，不能授权平台访问文件。Git worktree 是 Git 管理的工作树，与产品 Workspace 不是同一概念。

## 2. 核心表草案

下表是0.9执行基线结合0.11归属方向的过渡模型，尚未完成公开多空间契约；先按第11节与DEV-20补齐，不能照此直接上线。

所有 ID 用 UUID，时间用 timestamptz，服务器生成时间。下列为逻辑字段，工程实现可用迁移脚本拆表，但不得丢失约束。

| 表 | 核心字段 | 不变量 |
|---|---|---|
| workspaces | id, name, owner_user_id, timezone | 每用户私有个人空间；第一阶段每空间一个owner，精确约束待DEV-20 |
| principals | id, kind, display_name, historical_only | 稳定审计身份，不含登录秘密 |
| users | id, login_name, password_hash | 支持多个注册用户；旧凭证字段为基线参考，注册模型待DEV-20 |
| sessions | id_hash, user_id, csrf_secret, expires_at, revoked_at | 服务端可撤销，不导出秘密 |
| workspace_claims | project_id, host_label, workspace_label, execution_id, released_at | filesystem活跃占用唯一；logical不占用 |
| agents | id, name, disabled_at | 身份和 token 分离 |
| api_tokens | id, agent_id, token_hash, prefix, expires_at, revoked_at | 不保存明文 |
| project_grants | token_id, project_id, scopes | 读写均校验 |
| projects | id, workspace_id, key, name, default_ticket_type, integration_branch, row_version, archived_at | workspace内key唯一不变；约束与路由待DEV-20同步 |
| repositories | id, project_id, canonical_url, provider_repo_id, default_branch, local_aliases, configuration_revision | canonical_url 无凭据；同项目最多一个主仓库 |
| nodes | id, project_id, parent_id, title, position, row_version, archived_at | 同项目父子、无环、深度≤8 |
| specs | id, project_id, node_id, title, draft_body, published_revision_id, row_version, archived_at | 修订历史保留 |
| spec_revisions | id, spec_id, revision_no, body, sha256, published_at, actor_id | 唯一(spec_id, revision_no)，不可变 |
| instructions | id, project_id, draft_body, published_revision_id, row_version | 每项目一个有效文档 |
| instruction_revisions | id, instruction_id, revision_no, body, sha256, published_at, actor_id | 不可变 |
| tickets | id, project_id, node_id, number, type, state, definition_json, task_version, row_version, assignee_type, assignee_id, assignment_epoch, completion_gate, resume_to, archived_at | 唯一(project_id,number)；内容和行版本分开 |
| ticket_specs | ticket_id, spec_id | 同项目，最多5 |
| ticket_dependencies | ticket_id, depends_on_id | 唯一边、无环、同项目 |
| executions | id, ticket_id, actor_id, assignment_epoch, state, base_json, started_at, ended_at, last_report_at, row_version | 部分唯一索引保证每票最多一个active |
| context_snapshots | id, execution_id?, ticket_id, task_version, instruction_revision_id, spec_revision_ids, dependency_completion_ids, content_json, sha256, created_at | 不可变；正文可重放 |
| execution_acks | execution_id, snapshot_id, workspace_report_json, acknowledged_at | 只引用本执行与本票快照 |
| progress_entries | id, execution_id, body, kind, context_stale, created_at | 追加，不能覆盖旧记录 |
| completion_records | id, execution_id, ticket_id, snapshot_id, acceptance_json, result_json, evidence_json, completed_at | 不可变，reopen不删 |
| artifacts | id, execution_id, kind, uri, repository_id?, commit?, checksum?, provenance | 仅引用，不自动抓取 |
| delivery_confirmations | id, ticket_id, completion_id, dimension, state, actor_id, evidence, created_at | 审核/合并/部署独立追加 |
| events | id, workspace_id, project_id?, object_type, object_id, actor_id, kind, before_version, after_version, payload, created_at | 与业务写入同事务 |
| delivery_reports | id, execution_id, completion_id?, dimension, state, result_commit?, evidence, actor_id, created_at | AI只写自报，不写confirmed |
| idempotency_records | principal_id, route, key, body_sha256, response_status, response_json, expires_at | 同请求恢复；不同body冲突 |

第一期不建队列、模型调用、运行容器、计费或自动调度表。依赖更新、节点移动等涉及多行约束时，按稳定顺序锁定相关 project 行；禁止先检查后在无锁情况下写入。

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

同项目每个产生event的写事务，必须先锁project行，分配该project的next_event_sequence并持有锁至事务提交；序号增长与事件提交在同事务中。不能用普通数据库sequence的分配顺序冒充提交顺序。锁顺序统一project→按ID排序ticket→execution；无项目的管理事件使用workspace单独计数器，不混入项目cursor。幂等重放不新建event。

## 10. 知识与复盘的领域边界（待契约化）

术语原件见[词汇表](../GLOSSARY.md)，产品行为见[第13章](13-knowledge-retrospective.md)。知识提案与有效原件、审批与落实、复盘与action item分别建模；零产出有效，历史保留与当前上下文裁剪分开。代码版本事实不能由平台审批替代验证。

本章现有表、context签名及逻辑导出尚未包含新增模型。DEV-19须确定类型/修订/来源/范围、状态转换、授权、审批并发、原件发布失败、规则变更的context失效、去重及恢复语义。不得把任意正文塞入现有instruction或completion字段来绕过这些约束。

## 11. 多个个人空间的契约缺口

上表不能视为0.11的完整多空间模型。DEV-20须明确user/owner/principal/agent归属、服务身份、对象键、唯一约束及历史身份隔离；项目子对象的访问通过已验证空间授权，不信任客户端自报workspace。

重点覆盖相同项目key、跨空间UUID、缓存/幂等/活动cursor、同名agent、导出/恢复的历史ID冲突。历史principal不得因导入获得新空间登录或执行权限。隔离技术、URL及注册的事务模型尚未确定，不能仅加一列workspace_id便宣称完成。
