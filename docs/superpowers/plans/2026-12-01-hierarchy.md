# DEV-02 hierarchy implementation plan

> Execute inline with TDD and final review. Continues the user's authorized dependency sequence after real DEV-01 browser evidence.

**Goal:** Persist optional classification nodes and real nested backlog cards, enforcing structural safety without inventing execution, provider or completion behavior.

**Spec:** DEV-02; FR002–005/092–097; baseline0.14 Node/Ticket contracts.

**Architecture:** Add one versioned SQLite migration for nodes/tickets/audit/cursors. A common transactional command wrapper retains idempotency-before-ETag ordering. Validate all same-project trees and dependencies on the prospective graph before committing a move. Rendering remains the approved three-column design; incomplete backlog stays separate from ready tasks. No execution/start/Done command in this milestone.

## Tasks

- [ ] RED→GREEN real SQLite/HTTP tests: eight-level limit, cycle/cross-project refusal, stable IDs, ancestor archive protection, active-subtree guard, idempotency/ETag, atomic rollback, inherited module scope, no ancestor execution dependencies, audit append.
- [ ] Implement Node read/create/update and Ticket structural create/read/update/direct children; return exact existing schemas and honest unsupported execution capabilities. Add missing GET node tree contract as a concrete contract gap.
- [ ] Connect board classification and nested-card navigation to real endpoints, preserve drafts and pending requests using the native store, no simulated task state changes.
- [ ] Browser evidence for persisted node and nested-card creation/deep links; refresh/restart and two-project isolation.
- [ ] Root checks and final independent review. Global integration ATs remain explicitly pending and do not become false release claims.

## Review focus

- Archived ancestors or active executions cannot be bypassed by moving a descendant.
- Proposed tree change is checked together with existing dependency graph and every descendant depth.
- Child node scope always follows parent; cross-project UUIDs fail before writes.
- Monotonic ticket keys survive archive/restore and failed commands roll back all data/audit/idempotency.
- Counts use unique valid leaves; all-archived/cancelled ranges cannot become 100% complete.

## Ledger

2026-12-01: DEV-01 core accepted from 19 real browser cases, SQLite restart and scoped HTTP tests. Clean-machine remains user-skipped; shared later real-provider/release ATs remain pending. DEV-02 begins on this explicit evidence, without asserting later integration already works.

2026-12-01: Implemented migration 4 and strict same-project structural APIs. HTTP tests pass for cycle/depth/archive/active guards and accepted-ancestor preservation. Eight real Edge cases pass (experiments/dev-02/evidence/ui-results.json), including explicit stale-draft rebase, root-card scope propagation and SQLite/browser restart. Independent review identified conflict recovery, root module edits, root Node null parent, metadata invalidation and scoped progress gaps; fixed with targeted HTTP/browser evidence. Reviewer could not finish the remaining pass because its usage limit was reached; do not claim a clean full independent review. Global provider/execution ATs remain pending. Root check found stale generated docs, to regenerate after contract additions.
