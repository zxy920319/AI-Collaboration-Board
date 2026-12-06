# DEV17 history synchronization integration plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans inline, no implementation agents. One fresh final review of this phase only.

**Goal:** Fix GAP20-HISTORY-KEY with real HTTP/store evidence and start the DEV17 integration acceptance matrix while keeping live-provider and installer gates separate.

**Spec:** `docs/superpowers/plans/2026-12-06-history-sync-integration-design.md`; existing DEV17/24 tickets, API common idempotency/authority rules and DEV20 GAP handoff are binding.

**Architecture:** Add one focused observational-command wrapper around existing history sync, using the existing idempotency table, current request authority and unchanged projection paging. No provider send effect, schema/body/route or database migration changes.

**Stack:** TypeScript/Node test/Fastify injection/SQLite/controlled transport; existing project tests and documentation tools.

## Constraints and review focus

- No real account, model, provider process, user directory, system changes, merge/push/publish. Only owned test data/transport and authorized branch.
- Original-key replay returns the original successful result after current owner/session/project/thread/directory checks; disconnected provider must not prevent a valid cached read receipt. A changed body conflicts even during an in-flight command.
- Never hold SQLite locks across await; do not make a read-only reconciliation a send/delivery effect. Failure is not a successful receipt; page checkpoints retain existing bounded atomic behavior. A committed receipt survives app restart; interrupted reads can safely reread without new model input.
- Same-key followers each recheck their own request authority after awaiting; revocation must not leak cached/in-flight success. Active execution/assignment/provider pending approvals remain unchanged.
- Report AT subscenario pass/fail/not_run with evidence. Existing test counts and this fix cannot close whole DEV17, real provider, clean Windows or release gates.

### Task 1: Enforce observational command receipts

**Files:** create `apps/api/src/local/codex/history-command.ts`, `apps/api/test/history-sync-command.test.ts`; edit `apps/api/src/local/conversation-native.ts` only at history registration/import; use existing `native-write-fixture.ts`.
**Interfaces:** focused `createHistorySyncCommands(store)` exposes `run(request, check, read) -> Promise<HistorySyncResult>`. `check()` performs current authority and registered session/thread/directory validity; `read()` is deferred until no committed/in-flight receipt. Existing response DTO stays unchanged; use current canonicalJSON/digest and idempotency table.

- [x] RED actual HTTP tests missing and malformed key reject before thread/items/list, original result replays despite changed provider output, changed body conflicts, same-key concurrent request dispatches one read; assert no turn start/reply, no extra history messages/events on replay. Run `node --experimental-strip-types --test apps/api/test/history-sync-command.test.ts`; expected new tests fail on the actual original route.
- [x] Implement focused wrapper and route wiring; exact owner workspace/method/path key/body isolation, current checks before cached lookup and after awaited work. Preserve sync paging and existing error envelope, no locks around provider await. Run targeted test plus codex-history/conversation-writes/provider-effects; expected all pass.
- [x] Commit runtime fix checkpoint; do not close GAP until task2 restart/authority/failure integration is proven.

### Task 2: Authority, durability and failure integration evidence

**Files:** `apps/api/test/history-sync-command.test.ts`; bounded helper adjustments only if new reproductions require; `experiments/dev-17/README.md` and `experiments/dev-17/evidence/local-integration.json`; DEV17/24 progress/GAP report references and docs metadata.
**Interfaces:** task1 command wrapper and actual HTTP authority; existing persisted SQLite identity/receipt and history checkpoint. Matrix enumerates every DEV17 AT with actual scoped evidence and explicit outstanding live/environment parts.

- [x] Add independent tests for current project/session/directory denial before cached success, revocation during delayed read/follower, failed read retry without receipt, durable successful receipt after app/store restart with no provider call, and no SQLite transaction during awaited read. Observe failures for any new behavior gap before adjusting implementation.
- [x] Run `node --experimental-strip-types --test apps/api/test/history-sync-command.test.ts apps/api/test/codex-history.test.ts apps/api/test/conversation-writes.test.ts apps/api/test/provider-effects.test.ts apps/api/test/local-app.test.ts apps/api/test/agents.test.ts apps/api/test/executions.test.ts apps/api/test/decision-delivery.test.ts`; expected controlled local integration pass, real provider/install not_run.
- [x] Build per-AT integration evidence matrix with inputs/expected/observed, test source and explicit missing external gates; set DEV17 in_progress, keep all software AT open unless their entire scenario is proven. Receive GAP runtime only when above tests pass; docs audit history remains immutable. Run docs build/check and commit evidence checkpoint.

### Task 3: Final phase review and integration handoff

**Files:** final evidence/matrix, `docs/implementation-records/2026-12-06-history-sync-integration.md`, task/progress records.
**Interfaces:** whole-phase range from0111b1b includes receipt implementation and acceptance boundaries. One fresh read-only reviewer; no re-review.

- [x] Run `npm run check` and explicit audit unit tests; expected all pass. Independently review full phase with the constraints above verbatim, collect all material/minor/declined findings.
- [x] One RED→GREEN material fix pass if needed, full suite green; record every ruling and minor cost, archive precise commits/commands/counts/limits.
- [x] Commit local acceptance and remove only this phase workspace. Retain feature branch; handoff live provider and installation/clean-machine verification to user_manual_review/not_run per2026-12-06user steering, and continue code reliability and deliverable development, no integration menu or blanket release claim.
