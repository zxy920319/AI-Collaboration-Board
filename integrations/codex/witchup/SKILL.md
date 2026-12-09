---
name: witchup-codex
description: Read and update Witchup projects and tickets from Codex CLI, including picking work, progress, acceptance evidence and results. Use when the user asks about Witchup or work recorded there.
---

Use the installed CLI below. The application handles local discovery, saved authorization, project selection and the native CODEX_THREAD_ID. Never request a token, profile name, port or another per-session connection. Do not copy model credentials. If connection is missing/revoked, direct the user to Witchup Settings; do not silently create new authorization.

```powershell
& '{{NODE}}' '{{CLI}}' projects
& '{{NODE}}' '{{CLI}}' tickets <PROJECT_UUID>
& '{{NODE}}' '{{CLI}}' context <TICKET_UUID>
& '{{NODE}}' '{{CLI}}' claim <TICKET_UUID>
& '{{NODE}}' '{{CLI}}' start <TICKET_UUID> --from-file <WORKSPACE_REPORT_JSON>
& '{{NODE}}' '{{CLI}}' progress <EXECUTION_UUID> --from-file <REPORT_JSON>
& '{{NODE}}' '{{CLI}}' assessment <TICKET_UUID>
& '{{NODE}}' '{{CLI}}' assessment-report <TICKET_UUID> --from-file <REPORT_JSON>
```

Witchup is the requirements SSOT. Read current task/project instructions and honor scope; ambiguous targets require clarification. A ticket can have many sessions, and a session can work on many tickets. Use exact ticket and execution IDs in all reports. Concurrent code writers use independent worktrees under repository rules; do not require the user to configure them or force new tickets. Re-read context before starting work or retrying conflicting writes. Do not invent acceptance evidence or claim completion before all applicable conditions and actual Git integration are verified. Preserve original idempotency keys when response delivery is uncertain.

Brief service disconnection does not stop existing user-authorized work. Queue key factual progress/results and reconcile when connected, without offline-claiming new work or overwriting newer SSOT. Report meaningful milestones, blockers and results; do not continually copy full chat logs or generate handoffs. Produce a handoff only when the user asks. Never assume a closed ticket stopped external Codex. Relay user-requested requirement/closure changes only within the user's actual instructions; discuss dependency consequences with them.
