# DEV-25 Decision handback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist owner decisions and explicitly deliver them to the original Codex session with honest recovery.
**Architecture:** Immutable decision versions, durable native effects, exact correlation from read-only managed history, bounded native-draft UI.
**Tech Stack:** Node26, Fastify5, SQLite, vanilla browser JS, pinned Codex0.172.0.
**Spec:** docs/superpowers/plans/2026-12-03-decision-handback-design.md; DEV25, FR107, AT071.

## Global Constraints
- Freeze migrations1–22. No commits/push/publish; preserve dirty workspace. Ledger retained until committed.
- No owner/execution/epoch/progress changes. No blind resend, automatic provider calls on polling or borrowed desktop credentials.
- Real native login and provider tests remain not_run until run; synthetic transport faults are labelled.

## Review Focus
- Old in-flight worker after restart/retry cannot dispatch or overwrite a newer attempt.
- History negative evidence never authorizes resend; exact matching must belong to original managed thread.
- Save/replay/dispatch authority is checked even after concurrent context, question, directory or assignment changes.
- Two windows retain late edits and pending original command identity.
- Provider accepted never mutates business progress or advertises understood/Done.

### Task 1: Immutable decisions and contract
**Files:** Create apps/api/src/local/decisions.ts, decisions-schema.ts, apps/api/test/decisions.test.ts. Modify store.ts, app.ts, schemas.ts, contracts/openapi.json.
**Interfaces:** Produces registerDecisions and decision binding validation; consumes hierarchy.cardById and context.current/assertCurrent.
- [ ] Write and run failing API tests: save exact body/version and read durable unsent attention, zero provider effects, unchanged ticket; stale epoch/snapshot and wrong session reject; exact-key replay one record; immutable DB and migration23 rollback/retry.
- [ ] Implement migration23, captured snapshot binding/current decision check, owner-only paged decisions with derived delivery state; update strict contract.
- [ ] Run node --experimental-strip-types --test apps/api/test/decisions.test.ts. Expected PASS. task-done same command.

### Task 2: Outbox attempt and read-only reconciliation
**Files:** Modify codex/effects.ts, conversation-native.ts; create codex/handback.ts and test/decision-delivery.test.ts; extend provider-effects.test.ts.
**Interfaces:** Consumes Task1 decision capture; produces known-unsent explicit same-key retry, GET delivery and POST reconcile; no new model input from reconcile.
- [ ] RED tests: decision send exact binding; durable intent before RPC, failed-before-dispatch retry once, unknown blocks old/new keys, concurrent retry CAS, receipt recovery, original history correlation, empty/partial history stays unknown, restart status, original reply paths retained.
- [ ] Implement attempt UUID record CAS before dispatch and persistence; startup recovery; decision validation before both intent and frame; exact handback metadata; scoped GET/reconcile with strict If-Match and Idempotency-Key.
- [ ] Run node --experimental-strip-types --test apps/api/test/provider-effects.test.ts apps/api/test/decision-delivery.test.ts apps/api/test/conversation-writes.test.ts. Expected PASS. task-done same command.

### Task 3: Native durable decision UI
**Files:** Modify apps/web/src/conversations.js, conversation-model.js, test/conversation.test.mjs, desktop drafts whitelist if needed.
**Interfaces:** Consumes Tasks1/2 exact contracts; produces explicit save/save-and-send/reconcile/known-unsent retry/manual copy, no auto dispatch.
- [ ] Consult modern-web-guidance for native form submit and status messages before UI code. RED model tests preserving pending command identity and unknown retry guard.
- [ ] Implement labelled editor, paged decisions/history and delivery status, native exact drafts and generation guards; pending commands exclusive; conflict keeps original text and binding.
- [ ] Run npm test. Expected PASS. task-done same command.

### Task 4: Actual evidence and one independent review
**Files:** Create experiments/dev-25/README.md, verify-ui.mjs, evidence; update ticket25 and contract prose/storage.
**Interfaces:** Consumes Tasks1–3; produces labelled actual API/browser/fault evidence and separately real provider evidence or explicit not_run.
- [ ] Run actual browser save/restart, response-loss, concurrent edit/assignment, original-key recovery and mobile checks. Expected all local cases PASS.
- [ ] Dispatch one fresh reviewer of phase, then one RED→GREEN fix pass for material findings; record rulings and deferred minors in ledger.
- [ ] Run npm run check and record exact counts and limitations. Expected PASS. task-done same command. Continue next dependency-ready work.
