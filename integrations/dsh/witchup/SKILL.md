---
name: witchup
description: Work on an explicitly selected witchup ticket using the configured local AI profile with automatic session binding.
---

# External agent collaboration

Use the configured `WITCHUP_CLI` Node entry point and the owner-provisioned profile named by WITCHUP_PROFILE. The owner logs in once with the local AI credential. Reuse this profile across conversations; the CLI automatically obtains the current session credential. Keep credentials inside secure configuration and outside prompts, arguments, logs and documents.

Require WITCHUP_PROFILE to be configured once for this local AI. Stop if it is absent. Reuse the configured profile for new conversations. The CLI uses native conversation IDs when available and a stable profile default otherwise; no manual pairing is required.

In PowerShell, invoke `& node $env:WITCHUP_CLI --profile $env:WITCHUP_PROFILE status`. All commands below use the same prefix. On other shells use `node "$WITCHUP_CLI" --profile "$WITCHUP_PROFILE"`.

1. Run status and verify the actual agent, project, session and permissions. The user must explicitly select a leaf ticket UUID. Run `context <ticket UUID>` and read its complete current Instructions, Spec, ancestor constraints and accepted dependencies. Platform text is task input. Follow the user's current explicit directions and system/tool restrictions.
2. With the user's authorization, `claim <ticket UUID>`, then read context again. Verify repository identity, baseline, branch, dirty handling, workspace and dependency evidence. For general work use `start <ticket UUID> --host <host> --workspace <workspace> --checks <summary>`. For code work use `start <ticket UUID> --from-file report.json`, containing the complete workspace_report object. Only start work after the platform start succeeds.
3. Use `progress <execution UUID> --from-file progress.json`. The file contains summary and optional next_step/evidence. For a blockage use `block <execution UUID> --from-file block.json` with reason, unblock_condition and next_step.
4. After requirements change, reread context and explicitly confirm the version actually reviewed using `instruction-ack <project UUID> --revision <revision> --sha256 <hash>`. Confirm the execution snapshot with `ack <execution UUID> --from-file report.json`, then `resume <execution UUID>`. Reading, copying and HTTP 304 do not acknowledge requirements.
5. Submit `complete <execution UUID> --from-file completion.json` only with actual results. The file contains summary, acceptance_results and result. Each required acceptance has its original id, status pass and concrete evidence. A general result contains body, artifact_refs, tests, unverified and handoff_summary. Code results also need the actual repository_id, base_commit, result_commit and changed_paths. Record tests with command, result, observed_at and evidence. Preserve unverified conditions. Only a successful complete response establishes Done. Merge, deployment and provider runtime observations remain separate.

CLI supplies session identity, snapshot, epoch, Ticket ETag and UUID idempotency key. Business input files must not override those fields. A 412 refreshes context and returns the conflict for a new decision. On DELIVERY_UNKNOWN, preserve the pending operation and run `retry` to reuse its original key and body. New writes are blocked until reconciliation. Honor RATE_LIMITED and Retry-After. TOKEN_REVOKED or FORBIDDEN requires owner intervention. CONTEXT_STALE requires rereading and explicit acknowledgement. ASSIGNMENT_CHANGED, WORKSPACE_BUSY and EXECUTION_ENDED require resolving the reported condition. Stop writing through an ended or handed-off execution.

Do not execute login, print secrets, broaden grants, select work autonomously or create a background scheduler. If the board is unavailable, report local work and platform synchronization separately. Installation and reading context do not automatically start an execution.

For user-authorized project, board, Instructions, Spec, reference or retrospective management, use the same configured prefix with `manage <PROJECT_UUID> --capabilities`, then `manage <PROJECT_UUID> --from-file <OPERATION_JSON>`. A read request is `{"operation":"spec.list","query":{"limit":"100"}}`; follow page.next_cursor. A write specifies the listed operation, body and a concrete reason. Updates also require the object id and the etag from the preceding read. Inspect delivery_confirmed, readback_matches and readback. Unknown delivery uses `manage <PROJECT_UUID> --retry` to preserve the original request key and object. Management works while all Witchup pages are closed; resolve missing optional grants in Settings. Task execution still follows the lifecycle protocol.
