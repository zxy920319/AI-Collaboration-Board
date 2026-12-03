# DEV-03 task readiness and owner transitions

Continue the authorized dependency sequence using the executing-plans and TDD workflow. DEV-02 core evidence is in its ledger and real browser results.

## Scope

Implement owner prepare/block-before-start/unblock/cancel/reopen with explicit state guards, ETag and transactional idempotency. Validate title, description, stable acceptance IDs and a primary repository for code tasks before todo. Keep historical events; reopen requires a reason. No fake executions, auto-claim or completion. AI planning grants and execution-context checks stay pending their session/execution dependency implementations.

## Tasks

- [ ] Real HTTP tests fail first for missing preparation fields, code repository, invalid transitions, reasoned reopen, DAG race, replay audit uniqueness.
- [ ] Implement owner transitions and source event records, preserve current definitions and task versions on state-only transitions.
- [ ] Connect real state actions and editable dependencies to the existing board UI. Preserve native drafts and request identity across failures.
- [ ] Browser evidence for prepare/block/unblock/cancel/reopen and restored service state; rerun affected checks.

## Interface rulings

Structural edits already persist TicketDefinition and invalidate accepted ancestor closures. State commands use that exact record and command wrapper; no second source of task state. Execution-level cancel and active-blocked resume cannot be implemented before real execution lifecycle, so return ACTIVE_EXECUTION rather than pretending execution ended. Code repository exists in ProjectPatch; configuring it remains owner controlled.

2026-12-01: Owner transitions implemented, four real HTTP tests plus six real browser scenarios pass. Explicit prepare/missing fields, configured code repository, dependencies, block origin, cancel/reasoned reopen, replay uniqueness and restart verified. Terminal definition edits require reopen; dependency reopen preserves already-done downstream and flags context_changed. Full root check passed with 28 API, four web and one desktop tests before Spec extension. Session planning/execution acceptance still pending; no full DEV-03 done claim.
