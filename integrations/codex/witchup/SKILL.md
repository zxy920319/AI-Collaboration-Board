---
name: witchup-codex
description: Read and update Witchup projects and tickets from Codex CLI, including picking work, progress, acceptance evidence and results. Use when the user asks about Witchup or work recorded there.
---

Use the installed CLI below. The application handles local discovery, saved authorization, project selection and the native CODEX_THREAD_ID. Never request a token, profile name, port or another per-session connection. Do not copy model credentials. If connection is missing/revoked, direct the user to Witchup Settings; do not silently create new authorization.

```powershell
{{WITCHUP}} projects
{{WITCHUP}} tickets <PROJECT_UUID>
{{WITCHUP}} context <TICKET_UUID>
{{WITCHUP}} instruction-ack <PROJECT_UUID> --revision <REVISION> --sha256 <HASH>
{{WITCHUP}} claim <TICKET_UUID>
{{WITCHUP}} context <TICKET_UUID>
{{WITCHUP}} start <TICKET_UUID> --from-file <WORKSPACE_REPORT_JSON>
{{WITCHUP}} progress <EXECUTION_UUID> --from-file <REPORT_JSON>
{{WITCHUP}} block <EXECUTION_UUID> --from-file <BLOCK_JSON>
{{WITCHUP}} complete <EXECUTION_UUID> --from-file <RESULT_JSON>
{{WITCHUP}} assessment <TICKET_UUID>
{{WITCHUP}} assessment-report <TICKET_UUID> --from-file <REPORT_JSON>
```

Witchup is the requirements SSOT. Read current task/project instructions and honor scope; ambiguous targets require clarification. A ticket can have many sessions, and a session can work on many tickets. Use exact ticket and execution IDs in all reports. Concurrent code writers use independent worktrees under repository rules; do not require the user to configure them or force new tickets. Re-read context before starting work or retrying conflicting writes. Do not invent acceptance evidence or claim completion before all applicable conditions and actual Git integration are verified. Preserve original idempotency keys when response delivery is uncertain.

Brief service disconnection does not stop existing user-authorized work. Queue key factual progress/results and reconcile when connected, without offline-claiming new work or overwriting newer SSOT. Report meaningful milestones, blockers and results; do not continually copy full chat logs or generate handoffs. Produce a handoff only when the user asks. Never assume a closed ticket stopped external Codex. Relay user-requested requirement/closure changes only within the user's actual instructions; discuss dependency consequences with them.


Write structured command inputs to UTF-8 JSON files; do not put credentials in any input. A general task workspace report can be `{"host_label":"local Windows","workspace_label":"user-authorized task","workspace_mode":"logical","checks_summary":"Read current requirements and verified this task needs no repository"}`. Code tasks require the repository's actual workspace/Git report, not this logical example. Progress input is `{"summary":"Factual milestone and evidence","next_step":"Next authorized step"}`. Completion input is `{"summary":"Actual outcome","acceptance_results":[{"id":"AC-1","status":"pass","evidence":"Specific verified result"}],"result":{"body":"Outcome","artifact_refs":[],"tests":[],"unverified":[],"handoff_summary":"Remaining context"}}`; use the actual criterion IDs and never invent passes. Assessment reports use `criteria` with current evidence and optional completion_candidate; inspect the current assessment contract before submitting. Read back the ticket after completion and distinguish submitted, merged and completed.

If requirements change during an execution, read the new context and Instructions, acknowledge the actual new version with `instruction-ack`, then use `ack`/`resume` with a current execution snapshot and workspace report according to the response. On uncertain delivery, keep the original pending operation and use `retry`; do not recreate it with another idempotency key. A definite denial or revocation needs authorization resolved rather than repeated retries.


If queued facts need review, use `outbox <TICKET_UUID>` to inspect the exact original key, body, requirement snapshot and error. Discuss the changed facts with the user. Then `outbox-resolve <TICKET_UUID> --from-file <REVIEW_JSON>` accepts `{"key":"ORIGINAL_KEY","disposition":"archive","reason":"User reviewed; keep as historical fact without submitting stale result"}` or disposition `retry_original`. Archive preserves the encrypted original and releases later reports; retry keeps its original key and context checks, and cannot authorize overwriting newer requirements. Do not edit encrypted state or delete a queue to hide a conflict. An explicit authority refusal parks automatic replay until authorization changes; use Settings to resolve authorization.


After a ticket is already done/cancelled and you have finished your own writes, `release <EXECUTION_UUID> --from-file <JSON>` with `{"reason":"Finished my participation after ticket closure"}` ends only your own still-active participation and releases its workspace claim. It refuses open tickets. It does not terminate Codex or close the conversation, change the closed ticket, release another participant, or claim a successful result for that participation.

For user-requested project, board, document, reference or retrospective management, first inspect `{{WITCHUP}} manage <PROJECT_UUID> --capabilities`. Use `{{WITCHUP}} manage <PROJECT_UUID> --from-file <OPERATION_JSON>` for a listed operation. Read requests use `{"operation":"spec.list","query":{"limit":"100"}}`; retain page.next_cursor to continue. Create a draft with `{"operation":"spec.create","body":{"title":"Confirmed requirements","body":"User-approved content"},"reason":"User requested this specification"}`. Updates use the exact object id, previously read etag, body and reason. Project organization, draft editing and approved improvement-task creation use plan:write; Instructions publication, proposal review and project creation have distinct optional grants visible in capabilities and Settings.

After management writes, inspect delivery_confirmed, readback_matches and readback. A newer readback requires reviewing the current version before another update. On uncertain delivery, keep the pending request and run `{{WITCHUP}} manage <PROJECT_UUID> --retry`; this reuses the saved object and original key across restarts. These management operations use the existing background API and work with every Witchup page closed. Record permission or service blockers through the supported protocol. Task execution continues through claim/start and the lifecycle commands above.
