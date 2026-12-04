# DEV-15 logical recovery inventory — investigation in progress

Investigation base `744cb2c`, 2026-12-04. This inventory began before DEV31 review closure; its findings fed DEV15 implementation. At that point export/import routes were absent. Task1 now has a committed54collection contract; Task2 read exports are under verification. Import preview/Apply/UI and the DEV15 recovery gate remain incomplete; backup capability remains disabled.

Binding inputs: DEV15, FR062/063/103/114, domain data section12 and security/ops section4. Export schema2 is a logical object format, distinct from SQLite migration version26. Preview/apply are owner-only, authenticated, CSRF protected mutations with a10MiB body exception; ordinary routes keep their current limit. Empty initialized local workspace only; no merge or destructive replacement of existing projects. Failed apply must roll back all changes and preserve existing identity/login. Unknown schema/version and oversized bundles refuse explicitly.

## Contract gaps to close before implementing recovery

At investigation start ExportPayload had39 required collections with strict additionalProperties=false and could not represent all persisted business history. The following gaps were inputs to the54collection contract:

| Current persisted data | Existing logical field | Required resolution |
| --- | --- | --- |
| knowledge_candidates / knowledge_candidate_revisions | absent | Add explicit candidate and immutable revision collections using current strict schemas, preserve approved target/proofs/supersession |
| retrospective_revisions | only current retrospectives | Include immutable source revisions; source hashes and candidate references must survive |
| retrospective_action_links | retro_actions | Verify the schema matches current logical action key, input hash and source/candidate/task linkage; do not silently flatten these into current task state |
| spec_import_sources and spec_revision.import_source_id | no complete source collection | Preserve immutable imported source identity and provenance rather than only the current Reference link |
| tool_manifest_revisions / tool_environment_reports | current manifests/readiness only | Preserve exact revision/report history needed by context snapshots and execution acknowledgments |
| execution_ack_reports | execution_acks | Distinguish current acknowledgments from immutable reports; retain historical source identity |
| conversation_messages / conversation_turns / provider_requests / provider_effects | messages, session_events, provider_requests, deliveries | Preserve complete observed history and original delivery correlation; strip native connection capabilities; expire requests and prevent effect replay on restore |
| managed_bindings / managed_threads | session binding metadata | Retain only historical thread/binding evidence; never export a usable writer lease, connection capability or directory authorization |
| local identity / historical authors | workspaces / principals | Current DB has one local identity and agents but no complete historical-principal store. Design forward-only storage for imported historical authors while current owner stays the only authenticated owner |
| current tickets and completion/closure proof | tickets, executions, completions, closures, confirmations, assignment_history | Validate every denormalized current pointer against immutable historical objects and preserve recovery transformations |
| attachments.content | attachments / attachment_blobs | Decode strict canonical base64, validate hash/byte/MIME/image metadata, same-project references; no paths/URLs or disk extraction |
| owner_sessions, agent_tokens, session_credentials, directory_grants | intentionally excluded | Never include secret/verifier/prefix/actual directory roots or active grants; a restored historical identity must gain no rights |
| cursors, managed connection state, workspace_claims | intentionally not restored live | Regenerate cursors; remove live claims and connections; no external process call |

The39collection contract is a design input, not evidence that these mappings are implemented. The first implementation task must close these typed gaps and add a table-to-logical-field inclusion/exclusion inventory checked against the actual schema so new tables cannot silently disappear from backup. Existing strict schemas must be reused or explicitly extended; arbitrary JSON table dumps and raw database copies do not satisfy logical export.

## Recovery invariants to test

Every manifest collection must appear exactly once with the canonical collection count/hash; the preview hash covers the complete same bundle. Recheck all schema/reference/same-project/hash/image/cycle/ID constraints on Apply inside the transaction, not only in a previous preview. Preserve immutable authors and revisions. Active executions become stopped, affected tasks blocked/resume_to=todo, incomplete assignments/session pointers cleared with epoch/row-version increments, contexts stale. Agents disabled/historical-only; sessions unbound/inactive/writer_state=none; requests expired; undecided delivery outcomes unknown/reconcile_first. Do not copy durable operational idempotency receipts into live command handling: retain sanitized historical correlation only. No pending delivery, native draft, login, thread lease, directory claim or provider action auto-resumes.

Actual required evidence remains pending: complete round-trip with every business/history type and local photo bytes; tamper/cycle/foreign-reference/missing-attachment/nonempty-target rejection; transactional fault rollback; explicit no-provider-effect restore; separate SQLite/WAL backup and upgrade/recovery acceptance belongs to DEV16. No DEV15 or DEV16 software acceptance is claimed here.
