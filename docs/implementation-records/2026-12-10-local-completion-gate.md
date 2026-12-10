# Explicit local completion for code work

The owner can explicitly set a code ticket to `completion_gate: work_completed` when acceptance is local and integration is deferred. Previously leaf completion and code parent closure required a verified merge solely because the type was code, even after this gate was changed. That made the saved gate ineffective and blocked dependent work.

Completion now requires a verified merge only when the ticket gate is `merged`. Local code completion retains the repository identity, execution baseline, result commit, changed paths, tests, current context, acceptance coverage, ownership, and tool checks. Its delivery view remains `not_merged` / `not_deployed` in the absence of independent evidence. The exact accepted completion can feed dependency context and dependent start. Parent local closure uses accepted leaves without adding an implicit merge gate; a merged parent still requires merge evidence for code leaves.

Defaults remain conservative: code creation continues to default to merged. Local acceptance is an explicit subsequent ticket gate change under the existing planning/owner permission and context invalidation rules. No schema migration, data rewrite, fake merge receipt, task-type conversion, or dependency deletion is introduced. Existing immutable completion history and Git verification behavior are preserved.

Implementation boundary: independent `codex/work-completed-code-gate` worktree. This fixes a platform blocker encountered by a user-authorized local project; it does not change all projects to local acceptance or publish any website. Source verification and installed runtime activation must be reported separately.

Validation: protocol regressions cover missing code evidence, local code completion, truthful delivery state, dependency consumption/start, local code parent closure, and refusal of merged parent closure over unmerged code. Existing verified Git integration regression remains required. Run `npm run check` and regenerate/check documentation before claiming the source change is verified.

Local acceptance also avoids live Git observation when an earlier verified receipt exists. A real temporary Git regression verifies a merge, explicitly changes the gate, removes the temporary target ref, and proves local completion remains available. Historical delivery observations remain independently visible; this does not assert a fresh Git target observation.
