# DEV-19 复盘、经验与权威原件契约差异接收

日期：2026-12-06。基线：0.14，137项操作、294个命名schema。状态：本阶段独立接收前的语义核对记录；DEV-19仍为in_progress。本报告核对规格与实施责任，不把文档审阅、fixture或结构检查写成软件AT通过。

输入：[PRD](01-prd.md)、[领域模型](03-domain-data.md)、[API契约](05-api-contract.md)、[复盘要求](13-knowledge-retrospective.md)、[验收矩阵](08-acceptance.md)、[ADR-0006](adr/0006-scoped-retrospective-documents.md)、[ADR-0007](adr/0007-platform-project-instruction-authority.md)。历史ADR的原用户表述不改写；当前精确接口以0.14契约为准。

## 语义与差异表

下表代码、测试及实施记录均为仓库根相对位置。文档结论“已核对”表示该边界已有精确规格和可定位实施责任，不表示所有真实使用条件已验收。

| 编号 | 核对项与结论 | 规格、实施与负例证据 | 接收状态或后续责任 |
|---|---|---|---|
| D19-01 | Retro是关联文档，不是第四栏或执行状态；任务、根看板、分类看板各有明确scope | `Retrospective.scope`为ticket/board；`Ticket.board_column`仅todo/in_progress/done；`apps/api/src/local/retrospectives.ts::scope`区分ticket/node/board:root | 已核对；软件由DEV-30承担，不新增状态 |
| D19-02 | 同范围至多一个开放复盘，根索引引用同一记录和revision，不复制正文为第二原件 | `retrospective-schema.ts`的`retrospective_open_scope`唯一部分索引；创建事务拒绝`RETROSPECTIVE_OPEN`；列表使用无正文Summary并直达唯一id | 已核对；`retrospectives.test.ts`覆盖独立scope、唯一开放记录及body-free summary |
| D19-03 | 外部明确发起后可直接API创建/回写，不需要网页再建一次，也不自动唤醒模型 | `RetroCreate`要求scope、ticket_id、title、body、source_ids、user_instruction；来源由服务端actor/session生成，不接受客户端伪造provenance | 已核对；session上报保持`session_reported`，不伪称已验证人类指令；DEV-30负责实际路径 |
| D19-04 | 来源必须属于同项目和所选工作子树，父卡复盘可引用后代，根看板可引用本项目资料 | `retrospectives.ts::scope/sources`校验ticket/execution/completion/closure/decision/reference；外项目、伪造及无关来源拒绝 | 已核对；`source validation rejects unrelated/foreign/made-up evidence...`负例 |
| D19-05 | 零产出允许最小回执，不强制候选、action或长报告；未选择平台留存时不要求创建空文档 | `RetroCreate.body`允许空串；`RetroPatch`在recorded且body为空时要求非空receipt；有正文时不强制额外回执 | 已核对；`zero-output can close with a minimal receipt...`；不能把`receipt.minLength=0`误当成允许空正文且空回执结案 |
| D19-06 | 原报告与历史修订保留，记录后不改写；来源指令不是可任意PATCH的报告字段 | `RetroPatch`只允许title/body/source_ids/unknowns/state/receipt；recorded再次修改拒绝；`RetrospectiveRevision`保留record/provenance | 已核对；ETag冲突、不可变历史、归档及重试测试；无聊天关闭/压缩/定时触发 |
| D19-07 | AI可在当前授权内提案，不能借owner cookie自批；事实、建议、规则与改进不混为一个状态 | `CandidateCreate`绑定明确retro revision/proposal_key与来源哈希；提案需当前read及plan:write；review/implementation为owner动作 | 已核对；`candidates.test.ts`覆盖混合cookie/bearer、自批、过期授权、外项目与来源版本 |
| D19-08 | 批准不等于落实；规则只能落实到当前有效Instructions，不能用Spec或仓库自报绕过 | `CandidateReview.target`与分类约束；`CandidateImplementation`须核对当前发布revision/hash/摘录；仓库记录保持owner_reported，不能声称machine_verified | 语义已核对；三个候选写接口漏列幂等头、review/implementation漏列If-Match的机器声明由DEV-20在同阶段补齐，服务端已有command/match |
| D19-09 | 修订、合并、简化或废止先引用旧候选/版本；旧原件未移除时不伪称替代完成 | `change_type`、replaces的id/etag、superseded_by与不可变CandidateRevision；当前原件核对在落实时执行 | 已核对；替代版本陈旧、范围不符、仓库替代不支持仍可拒绝、旧指导移除的负例 |
| D19-10 | 改进经owner确认形成普通backlog Ticket；逻辑action_key与HTTP Idempotency-Key不同，批准/建票都不等于执行完成 | `RetroActionRequest`/`CandidateActionCreate`；同一事务建票、链接、事件与幂等；不同逻辑key不能偷领原链接 | 已核对；`retrospective-actions.test.ts`覆盖新HTTP key重试同逻辑动作、晚失败回滚、父卡收口失效和实际成果证明；DEV-30/08/11负责软件 |
| D19-11 | context给出必要原件/约束，经验按需读取；阅读/发送不隐式ack，不把全部历史注入每票 | `ContextSnapshot`与独立Instruction/Spec读取、显式ack；唯一平台Instructions原件，References仅资料入口 | 已核对；`context.test.ts`与`instructions.test.ts`；真实模型是否正确遵从当前指令仍由其真实集成验收承担 |
| D19-12 | 恢复保留复盘、候选、action链接、版本、历史作者及来源；权限和活跃执行不随历史恢复 | `ExportPayload`命名历史schema；`export-inventory.ts`明确列策略；恢复校验引用/哈希并停用活跃执行和会话、排除有效凭据/授权/重放能力 | 已核对；`export-contract.test.ts`、`imports.test.ts`、`import-review.test.ts`与DEV-15记录；真实灾备/安装/provider仍独立待验收 |

## 原文、发布和哈希边界

草稿、Spec导入原件及复盘历史原文按其原始内容保存，界面语言切换不统一换行、不改来源语言。Instructions/Spec的显式发布会按已有契约将发布正文规范为LF，发布revision的sha256覆盖该发布正文的确切UTF-8；导入原件另有原始/规范化摘要。Context签名则覆盖规定的递归排序紧凑JSON，不能把三种摘要混用。`instructions.ts`发布路径明确执行LF规范化，这不是本次文档复核新增的运行行为。

## DEV-19逐项责任映射

实现责任保持机器索引原有分配。下列软件AT均不因本报告而改成pass；已有局部测试仅作为对应边界证据。最终整体验收、实际provider、安装与使用试跑另由其责任票接收。

| FR / AT | 代码责任票 | 本次核对证据与尚未替代的验收 |
|---|---|---|
| FR-070 / AT-036 | DEV-07、DEV-30 | 完整必要context、按需引用、超限拒绝不截断；不等于所有真实任务的阅读效果 |
| FR-071 / AT-037 | DEV-07、DEV-30 | 唯一原件、来源和修订；不自动检查外部仓库所有说明 |
| FR-072 / AT-038 | DEV-07、DEV-30 | 当前用户指令/共同原件/历史经验分离，命令和失败原文保留；真实AI遵从与实际工具执行不由文档推断 |
| FR-073 / AT-039 | DEV-30 | owner审批、分类、当前发布证明；不把批准写为生效或效果已验证 |
| FR-074 / AT-040 | DEV-30 | 替代引用、旧版本追溯、当前原件移除校验；仓库替代能力不伪支持 |
| FR-075 / AT-041 | DEV-30 | 显式user_instruction来源及手动API；不采集外部聊天，不以定时/关闭自动触发 |
| FR-076 / AT-042 | DEV-30 | 最小回执及空正文条件；不强制提案/action/长报告 |
| FR-077 / AT-043 | DEV-30 | 普通票动作链接与明确成果证明；不自动执行或强制每票效果报告 |
| FR-096 / AT-060 | DEV-30 | scope、唯一索引、来源链接、三栏不变；实际入口见DEV-30及DEV-28窗口证据 |
| FR-101 / AT-065 | DEV-09、DEV-30 | 自报/事实/未知分层、来源与最近进展；60秒定位的真实用户试跑未由本报告计时或宣称通过，不采集内部思维 |
| FR-102 / AT-066 | DEV-30 | 外部API直接创建/回写、子树来源、零产出、候选及action去重；真实外部对话联合闭环仍有独立门槛 |

## 验证与接收边界

`tools/audit_contracts.py`是只读规格审计，检查命名/封闭形状、声明/责任和已知差异，不是JSON Schema实例验证器。其5组负例使用内存中的拟议修正规格，不代表当前缺口已经关闭。初始9项差异及其原基线哈希保存在`contracts/contract-audit-pre-reception.json`；候选声明在DEV-20步骤接收后才从实际审计中消失。

相关软件证据包括`apps/api/test/retrospectives.test.ts`、`retrospective-actions.test.ts`、`candidates.test.ts`、`context.test.ts`、`instructions.test.ts`、`export-contract.test.ts`，以及`experiments/dev-30/README.md`、`experiments/dev-15/README.md`和已归档的权威原件/恢复/中英窗口阶段。本步骤实际重跑上述6个测试文件，42/42通过，日志`tmp/contract-audit-dev19-focused-software.log`。最新通用代码门槛为326 API、125 web、18 desktop通过；它不自动使本票所列全部AT通过。

本步骤只作语义核对 checkpoint。DEV-19最终文档接收须待本阶段独立复核；DEV-07/09/15/30及整体验收票仍各自承担实现和实际环境责任。

## 最终文档接收（2026-12-06）

以上保留步骤checkpoint与初始差异语境。现经本阶段一次独立复核，5项实质审计漏检均经RED→GREEN修复，10组审计测试通过，当前CLI零文档错误。DEV-19/20仅文档责任接收为done；软件AT不随之通过。保留2项次要问题、全部裁决及真实环境限制见仓库根`docs/implementation-records/2026-12-06-contract-baseline-audit.md`，验证结果见[验证记录](../contracts/contract-audit-verification.json)。
