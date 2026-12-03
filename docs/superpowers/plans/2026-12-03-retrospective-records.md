# DEV-30 Retrospective Records Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Persist explicit scoped retrospective history without changing task progress or published rules.
**Architecture:** SQLite forward migration25, source-bound records and immutable revisions, authorized local API, one root index and native-draft mobile detail.
**Tech Stack:** Existing Node26/Fastify/SQLite/vanilla JavaScript/Edge.
**Spec:** 2026-12-03-retrospective-records-design.md; DEV30 FR070–077/096/101/102. This is the record-layer subphase, not full DEV30 acceptance.

## Global Constraints
- Freeze migrations1–24, preserve main checkpoint, no pushes/deployment or shared credential use.
- No implicit model/source-body/AI execution, no real task state or owner/epoch/occupation mutation.
- History is source-labelled and on demand; no second current Instructions authority.
- Existing provider/clean-machine gates remain open separately.

## Review Focus
- Session tokens cannot self-approve, forge owner provenance or cross project boundaries.
- Same-scope different-key races and ambiguous responses cannot create duplicate open documents.
- Old revisions are immutable; exact text/unknowns/zero-output receipts survive restart.
- Source references cannot bypass subtree/project boundaries, even with multiple grants.
- Pending native draft writes survive navigation; old callbacks cannot overwrite a new scope.

### Task 1: Durable authorized retrospective API
**Files:** local/retrospectives.ts, retrospective-schema.ts, store.ts/app.ts/agents.ts/schemas.ts; test/retrospectives.test.ts; OpenAPI/prose.
**Interface:** GET/POST /projects/:id/retrospectives; GET/PATCH /retrospectives/:id; GET /retrospectives/:id/revisions. Current list root has optional ticket_id/node_id filters; one open draft per scope. Mutations use existing command transaction, ETag and idempotency.
- [x] RED tests owner/session creation, same-key replay/different-key conflict, zero-output, source validation, archived scope rejection, revisions, unchanged context/task/provider, principal cursors, revoke and migration rollback.
- [x] Implement bounded strict runtime/OpenAPI schemas, forward-only tables and activity audit; source-labelled manual writes.
- [x] Focused tests and typecheck PASS; ledger task done.

### Task 2: Work-scope entry and root document index
**Files:** web/src/retrospectives.js, hierarchy.js/document-pages.js/app build and static allowlist as needed; experiments/dev-30/verify-records.mjs and README.
**Interface:** section=retrospectives, retro UUID detail, scope selectors. Native exact draft/pending recovery, ETag conflicts and only explicit save/finalize. Same unique API record in both scope and root index.
- [x] Consult web guidance and write actual UI acceptance before product implementation.
- [x] Prove390px explicit work-scope creation, root backlink/single body, zero-output, exact drafts/restart, stale-save conflict, original-key response-loss retry, no native sends/task changes.
- [x] One independent record-layer review and one material fix pass; full npm run check; ledger completion and remaining full DEV30 gates. No re-review loop.
