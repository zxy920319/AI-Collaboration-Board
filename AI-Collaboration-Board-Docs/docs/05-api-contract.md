# HTTP API 契约

**0.13 适用边界：** 本章50项路由及机器契约保留为旧基线对照，不是[当前 MVP](15-collaboration-mvp.md)的完整接口或权限权威。需补 AI 规划写入、session 绑定/认领/释放、父子卡与子看板读取、聚合收口/失效、决定/变化、手动复盘和 Retro 操作。本文旧 owner-only 与人工 assignee 限制待 DEV-19/20 修订；不得据产品文字声称这些旧路由已获得新能力。

接口版本 /api/v1。本文为业务语义权威，contracts/openapi.json 是对应结构草案，实施前须通过契约测试校验一致。时间为 ISO 8601 UTC，UUID 为对象ID，ticket_key为人类可读别名。所有写入只接受 JSON；正文中任意URI、路径、命令均为数据，不由服务器执行。

**0.11适用边界：** 以下50项操作是0.9执行基线参考，尚无注册、账号恢复及完整多空间契约。owner必须理解为当前授权空间的所有者；DEV-20完成前不能据这些路由直接实施公开多用户服务。

## 1. 认证和共同规则

浏览器使用 HttpOnly、Secure、SameSite=Lax 的 session cookie，写入同时要求 CSRF token 和同源校验。AI使用 Authorization: Bearer <token>。owner会话与agent令牌分开，第一期不提供API owner bearer token。可为owner自己的AI创建agent身份，权限仍受限。

read范围包括 context、项目结构、Spec/instruction发布正文、依赖摘要；write范围细分 execution:start、execution:report、execution:complete。token必须获项目grant且agent匹配人工assignee。所有agent令牌都无owner管理权限。无权对象返回404，已知项目下操作越权返回403。

登录前先GET /auth/csrf，获取匿名nonce和绑定cookie；POST login同时验证nonce与Origin，成功后旋转为登录session的CSRF值。

返回格式：单对象 {data:{...},meta:{request_id}}；列表 {data:[],page:{next_cursor,has_more},meta:{request_id}}。写入错误 {error:{code,message,details,retryable},meta:{request_id}}，不回显token、SQL、堆栈或私人目录。

可变对象GET返回强ETag，如 "ticket-UUID-v12"。有状态覆盖写入要求If-Match；缺失428，版本不符412。If-Match只属于该对象，不可把project标签传给ticket。对execution状态命令，If-Match统一使用所属ticket当前ETag，响应返回更新后的ticket ETag；execution详情有自己的ETag，仅其独立字段编辑使用。

除登录/登出外，所有POST/PATCH业务写入要求Idempotency-Key（UUID），包括owner表单。认证与当前项目授权先检查，再查幂等结果，然后检查If-Match和业务状态。同一actor+完整规范路径+key和同一body哈希返回原状态码/原业务结果，meta可注明replayed；同key不同body返回409 IDEMPOTENCY_KEY_REUSED。第一期不自动清除幂等记录，expires_at为null；token轮换不改变actor身份。旧agent可在仍有项目读取授权时查看自己先前成功响应，不能因此重新取得执行权。

token签发是一次显示秘密的特例：幂等记录只保存token ID及非秘密元数据，重放不返回明文，响应token_secret=null与secret_reissue_required=true；首次响应丢失时owner撤销该token并重新签发，不能从服务端找回。auth/login和logout不缓存含会话凭据的幂等响应。

人工指派统一用assignee:{kind:owner|agent,id:UUID}或null，handoff用new_assignee，同一模型同时支持owner自己执行和agent执行。

列表cursor为不透明keyset游标，排序为(created_at,id)或明示(position,id)。活动cursor为项目内单调sequence，不用时间戳当唯一游标。读变更接口只返回授权范围，授权变化需要重新取完整列表。

## 2. 路由目录

| 方法和路径 | 身份 | 语义 |
|---|---|---|
| GET /auth/csrf | 无 | 获取登录用匿名CSRF nonce及同源cookie，不返回身份信息 |
| POST /auth/login | 未登录 | 登录，创建cookie session；也要求登录CSRF/Origin保护 |
| POST /auth/logout | owner | 撤销当前session |
| GET /auth/session | owner | 当前身份与CSRF令牌 |
| GET /projects | owner/agent | agent仅见有grant项目 |
| POST /projects | owner | 创建项目 |
| GET /projects/{project_id} | owner/agent | 项目、仓库与设置摘要 |
| PATCH /projects/{project_id} | owner | 修改名称、设置或归档 |
| GET /projects/{project_id}/tree | owner/agent | 树、节点聚合数，带tree_version |
| POST /projects/{project_id}/nodes | owner | 创建Node |
| PATCH /nodes/{node_id} | owner | 改名/移动/排序/归档，验证子树约束 |
| GET /projects/{project_id}/tickets | owner/agent | node_id、include_descendants、state、q等过滤 |
| POST /projects/{project_id}/tickets | owner | 创建ticket |
| GET /tickets/{ticket_id} | owner/agent | 当前任务与状态、ETag |
| PATCH /tickets/{ticket_id} | owner | 修改定义、node、排序或人工指派；不能改active归属 |
| GET /tickets/{ticket_id}/context | owner/agent | 构建不可变context，分别返回context ETag与ticket写标签 |
| POST /tickets/{ticket_id}/start | 当前人工assignee | start事务，返回execution和ticket |
| POST /tickets/{ticket_id}/transition | owner | prepare、block_before_start、unblock_before_start、cancel、reopen；不提供任意state覆盖 |
| POST /executions/{execution_id}/progress | 当前执行者/owner | 追加进展；无需If-Match，校验归属和epoch |
| POST /executions/{execution_id}/ack | 当前执行者 | 确认新snapshot与本地核对，要求ticket If-Match |
| POST /executions/{execution_id}/block | 当前执行者/owner | 阻塞，要求ticket If-Match |
| POST /executions/{execution_id}/resume | 当前执行者/owner | 恢复同execution，要求ticket If-Match及当前context |
| POST /executions/{execution_id}/handoff | owner | 结束旧execution并指派新assignee/principal，回todo |
| POST /executions/{execution_id}/stop | owner | 停止旧execution并回todo，保留指派或清空 |
| POST /executions/{execution_id}/complete | 当前执行者/owner | 完成事务，要求ticket If-Match |
| GET /tickets/{ticket_id}/executions | owner/agent | 执行、交接与结果，分页 |
| POST /executions/{execution_id}/delivery-reports | 当前执行者或该执行历史作者/owner | 追加已合并/已部署自报，不能写confirmed |
| POST /tickets/{ticket_id}/confirmations | owner | 追加review/integration/deployment确认，可绑定active execution或completion |
| GET /projects/{project_id}/specs | owner/agent | Spec元数据列表 |
| POST /projects/{project_id}/specs | owner | 新Spec |
| GET /specs/{spec_id} | owner/agent | owner可view=draft取得草稿和ETag；agent只读发布版本 |
| PATCH /specs/{spec_id} | owner | 草稿、标题或归档 |
| POST /specs/{spec_id}/publish | owner | 新不可变修订 |
| GET /specs/{spec_id}/revisions/{revision_no} | owner/agent | 指定发布正文与hash |
| GET /projects/{project_id}/instruction | owner/agent | agent仅见已发布正文；owner可选draft |
| PATCH /projects/{project_id}/instruction | owner | 更新草稿 |
| POST /projects/{project_id}/instruction/publish | owner | 发布并使active context过期 |
| GET /projects/{project_id}/activity | owner/agent | 按after_cursor增量查询，可按object筛选 |
| GET /projects/{project_id}/export | owner | 完整单项目JSON或Markdown，不带凭据 |
| GET /workspace/export | owner | 完整逻辑JSON，含schema_version |
| POST /workspace/import/preview | owner | 预检受限JSON，返回内容hash和影响，不写业务对象 |
| POST /workspace/import/apply | owner | 仅空workspace，携预检hash，事务恢复 |
| GET /agents | owner | 身份列表 |
| GET /agents/{agent_id} | owner | 读取身份与当前ETag |
| PATCH /agents/{agent_id} | owner | 改名或启用/停用，立即影响请求授权并审计 |
| POST /agents | owner | 创建agent |
| POST /agents/{agent_id}/tokens | owner | 创建/轮换，明文一次显示 |
| POST /tokens/{token_id}/revoke | owner | 立即撤销 |
| GET /health/live | 无 | 进程存活，无版本和配置细节 |
| GET /health/ready | 内网运维 | DB与迁移就绪，不泄露连接信息 |

tree返回每个Node的row_version和etag，供owner更新；GET instruction?view=draft仅owner可用，返回草稿ETag，默认读取发布正文。列表中的对象etag不能拿其他对象的etag替代。

仓库登记通过owner PATCH project的repository字段创建/修改，活跃执行存在时禁止变更主仓库身份或integration_branch。publish的If-Match指向Spec/Instruction草稿对象；返回修订及新ETag。所有跨项目引用拒绝。

GET context的ETag用于context签名缓存；所属ticket的写入版本通过X-Ticket-ETag响应头及data.ticket.etag返回。客户端start/ack/complete必须使用ticket标签，不能把context ETag传到If-Match。

GET context允许产生内部不可变快照缓存，不改变业务状态、不产生「开始执行」事件；相同内容签名复用快照，不允许每次读取无限制造大正文。

## 3. 创建与准备任务

```json
{
  "title": "增加采集结果去重",
  "type": "code",
  "node_id": "11111111-1111-4111-8111-111111111111",
  "definition": {
    "description": "按已发布Spec处理重复帧",
    "scope": ["采集处理模块"],
    "out_of_scope": ["线上部署"],
    "acceptance": [{"id":"AC-01","text":"重复输入不重复落库","required":true}],
    "spec_ids": [],
    "depends_on_ids": [],
    "resource_scopes": ["repo:primary/src/collector/**"]
  },
  "completion_gate": "work_completed",
  "priority": "P2"
}
```

新票初始backlog。owner通过transition action=prepare变todo，另用PATCH assignee指派；可以在同一owner编辑操作准备时返回缺失项，避免创建后静默进入可执行状态。active票的assignee变更返回409 ACTIVE_EXECUTION，要求handoff。

## 4. context

响应的data含snapshot_id、snapshot_sha256、created_at、content及ticket:{id,etag}。content才是签名对象，包含ticket定义/task_version/assignment_epoch、instruction正文及hash、Spec发布修订、直接依赖成果和repository配置revision。完整合法形状见[示例JSON](../examples/sample-context.json)。

ETag响应头属于context内容签名；X-Ticket-ETag及data.ticket.etag是后续start/ack/complete的If-Match。二者不得混用。签名精确规则见领域文档第8节。example.invalid是保留示例域，不是实际项目来源。

## 5. start

Headers：Authorization或owner session、If-Match: "ticket-...-v12"、Idempotency-Key: <uuid>。

```json
{
  "snapshot_id":"22222222-2222-4222-8222-222222222222",
  "expected_assignment_epoch":2,
  "workspace_report":{
    "host_label":"desktop-a",
    "workspace_label":"rp4-ticket-021",
    "repository_id":"55555555-5555-4555-8555-555555555555",
    "repository_identity_match":true,
    "branch":"task/RP4-021",
    "base_commit":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "dirty":false,
    "dependency_checks":[],
    "checks_summary":"已核对remote与依赖，未改线上"
  }
}
```

201返回execution_id、ticket、acked_snapshot_id、assignment_epoch。general票允许无repository/commit，但host_label、workspace_label和核对摘要仍须有；纯资料工作可使用workspace_label=logical，不锁实际目录，必须显式workspace_mode=logical。code票只允许workspace_mode=filesystem。默认workspace_mode=filesystem。

第一期仅声明并校验dirty情况，dirty=true要求dirty_handling说明已有改动归属与隔离方法；不能直接强制reset。并行共享目录通过workspace_claim按project+host+workspace标识互斥，标识由使用者负责一致。

## 6. progress、阻塞、ack与交接

progress正文：{expected_assignment_epoch, summary, next_step?, evidence?:[], client_reported_at?}。服务器created_at为权威，客户端时间仅注明来源。一次写入不改变task_version，不要求If-Match；依然检查execution活跃、指派与epoch，旧上下文可以记context_stale=true。

block正文：{expected_assignment_epoch, reason, unblock_condition, next_step}。resume正文：{expected_assignment_epoch,snapshot_id}；snapshot须已ack且仍有效。未启动blocked票由transition unblock_before_start恢复todo，不伪造execution。

ack正文与start核对信息相同，snapshot必须属于同票，重算签名有效，再追加execution_acks。ack不自动证明测试通过，完成仍按当前验收检查。

handoff：{new_assignee,reason,handoff:{summary,source_refs,dirty_handling,tests,remaining,external_actions,next_step}}。stop：{reason,clear_assignee:boolean}。二者都结束旧execution、释放workspace_claim、递增epoch并回todo。owner应先在实际AI工具停止旧执行，本平台不发送终止信号。

## 7. complete

```json
{
  "expected_assignment_epoch":2,
  "snapshot_id":"22222222-2222-4222-8222-222222222222",
  "summary":"已完成去重并验证",
  "acceptance_results":[{"id":"AC-01","status":"pass","evidence":"测试日志引用或简短结果"}],
  "result":{
    "repository_id":"55555555-5555-4555-8555-555555555555",
    "base_commit":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "result_commit":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "changed_paths":["src/collector.ts"],
    "artifact_refs":[{"kind":"commit","uri":"https://example.invalid/owner/project/commit/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}],
    "tests":[{"command":"项目实际测试命令","result":"pass","observed_at":"2026-11-29T17:00:00Z","evidence":"日志引用"}],
    "unverified":["未部署线上"],
    "handoff_summary":"成果位于指定commit，可供后续任务获取"
  }
}
```

强制验收漏项、重复AC ID、未知AC ID或非pass均422。general结果可使用result.body，最多200,000 UTF-8字节，不要求伪造commit。code要求的字段由服务端按type条件校验。complete不能直接提交confirmed_merged/deployed；那些只能来自owner的confirmations。成功200，响应同一completion_id、execution和done ticket、新ticket ETag。

## 8. 错误码

| HTTP | code | 客户端动作 |
|---|---|---|
| 401 | UNAUTHENTICATED / TOKEN_REVOKED | 获取合法凭据；不自动改用owner |
| 403 | FORBIDDEN / ASSIGNEE_MISMATCH | 请求owner授权或指派 |
| 404 | NOT_FOUND | 核对对象和项目权限 |
| 409 | ACTIVE_EXECUTION / WORKSPACE_BUSY | 不开始修改，等待owner协调 |
| 409 | ASSIGNMENT_CHANGED / EXECUTION_ENDED | 停止旧执行写入，交接 |
| 409 | CONTEXT_STALE | 获取新context，审查并ack |
| 409 | DEPENDENCY_NOT_DONE / DEPENDENCY_CYCLE | 展示依赖冲突 |
| 409 | IDEMPOTENCY_KEY_REUSED | 不盲目换键；先核对原请求 |
| 409 | MERGE_CONFIRMATION_REQUIRED | owner确认确切result_commit |
| 412 | VERSION_MISMATCH | 保留草稿，读最新ETag再比较 |
| 422 | VALIDATION_FAILED / CONTEXT_TOO_LARGE | 修正字段或拆分任务 |
| 428 | PRECONDITION_REQUIRED | 先GET对象取得ETag |
| 429 | RATE_LIMITED | 按Retry-After退避，原键重试 |
| 503 | SERVICE_UNAVAILABLE | 保留本地产物，恢复后核对归属 |

错误优先级：认证/当前授权 → 幂等重放 → If-Match → 执行/epoch/依赖/context → 字段语义；结构解析无效JSON可先400。跨项目无权访问统一404。服务端请求ID贯穿日志和响应，不包含密钥。

## 9. 更新检测和限流

GET activity?after_cursor=...&limit=50是网页增量入口，默认最近事件；首次明确cursor=0才从头分页。同项目事务先锁project再分配event序号并持锁至提交，确保不会跳过晚提交的较小序号。事件含受影响对象ID和版本，不默认携带全部长正文，客户端按需拉对象。context可If-None-Match，ETag按完整签名；304不创建ack。

agent初始每token读120次/分钟、写30次/分钟，另按agent汇总同上限防止多token绕过；owner限流单独设置，登录按账户/IP保护。值为初期默认可配置，行为及429测试必须有。每条写命令控制事务时间，网络抓取和文件访问不在事务中执行。

## 10. 自报、确认与归档边界

delivery-reports正文为{dimension:integration|deployment,state:reported_merged|not_merged|reported_deployed|not_deployed,result_commit?,evidence}，维度和state须匹配；code要求result_commit。只允许该execution作者或owner追加，不能改任务范围或归属。已结束execution的作者仍可补交该次历史成果自报，但不能progress/complete或覆盖新的execution；页面当前徽标仅使用当前execution/最新completion对应成果。

complete可用review_requested=true将审核标记pending，否则not_requested。confirmations的dimension=review时state只能accepted/rejected，rejected须reopen_reason且在同事务重开；integration/deployment的confirmed状态仅owner可写，绑定确切result_commit与execution/completion。有效owner确认优先于同成果的AI自报；owner撤销确认须追加reason，不删除历史。新execution/不同commit不继承旧确认。

归档对象或归档祖先下的业务写入返回409 ARCHIVED，restore归档本身及必要管理操作例外。归档任何范围前校验无active execution。逻辑导入preview/apply的HTTP正文上限为10MiB，其余路由1MiB，反向代理与框架使用同样例外配置。

## 11. Agent启用与停用

owner通过GET /agents/{agent_id}取得ETag，再以PATCH {name?,disabled?:boolean}更新，要求If-Match和幂等键。disabled立即使其全部token请求返回403 AGENT_DISABLED，启用不恢复已撤销/过期token。停用不终止外部AI、不结束active execution、不释放workspace_claim；owner须先实际停止工具，再用stop/handoff处理执行。恢复导入的agent默认disabled，owner核对后显式启用并重新签发受限token。

## 10. 0.10 新增范围的契约缺口

本章与OpenAPI的50项操作覆盖0.9任务执行基线，尚未覆盖FR-070至FR-077。现有instruction发布不等于完整知识审批与复盘接口，也不自动给agent新增权限。

DEV-19先补MVP知识候选/审批/分类/变更、原件落实及context选择/签名/失效、权限、幂等、审计和恢复契约；专用复盘及action到Ticket创建的FR-075至FR-077契约留后续。无有用知识候选无需提交。路径、字段和scope未定；任何后续实现须先同步本章、OpenAPI、示例及验收，再宣称接口覆盖新增范围。

## 11. 公开服务的契约缺口

FR-080至FR-087由DEV-20补齐。所有直接按UUID或key访问、agent管理、scope、context/条件读取、事件cursor和幂等均须绑定服务端验证的个人空间；/workspace表示当前获授权空间，不是全站数据。

注册/验证/恢复/账号关闭、首次空间创建、空间路由与同名key、服务运维身份、用户导入的历史ID映射及防跨空间恢复均待定。严格请求/响应、错误、权限和示例需同步OpenAPI；现有接口数量不代表公开范围完整。
