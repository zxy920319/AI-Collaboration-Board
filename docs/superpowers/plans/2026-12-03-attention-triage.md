# DEV-29 attention triage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deduplicated cross-tree attention with direct mobile processing and honest counts.
**Architecture:** Read-only derived local attention, native effect indexes, existing hierarchy carriers and bounded matches; stable navigation and native drafts.
**Tech Stack:** Node26/Fastify/SQLite/vanilla JS/Edge.
**Spec:** docs/superpowers/plans/2026-12-03-attention-triage-design.md; DEV29 FR113 AT077.

## Global Constraints
- Freeze migrations1–23, preserve dirty worktree/no commits or publishing, keep ledgers.
- No model/network/file-content calls or business mutations during triage. No automatic external retry.
- DEV24/25 live provider and DEV21 clean-machine remain separate not_run/user-skipped limits.
- Count actual matching ticket IDs once; carrier ancestors never inflate total; direct-column counts retain scope semantics.

## Review Focus
- Effect status changes without ticket ETag changes invalidate derived cursors and attention.
- Missing/cancelled/archived/cross-project ancestors cannot leak descendants or links.
- Multiple reasons on one grandchild do not inflate total or parent carrier count.
- Mobile direct navigation cannot lose a pending original native command or return to an unsafe URL.
- Polling must preserve an older match page, selected status and scroll position.

### Task 1: Derived attention API and immutable forward indexes
**Files:** Create apps/api/src/local/attention.ts and attention-schema.ts, test/attention.test.ts; modify store.ts/app.ts/OpenAPI/runtime schemas/prose.
**Interfaces:** Consumes metadata(store,project), decisions, provider_effects, conversation_turns/requests, references. Produces owner GET /projects/:id/attention with query scope and reason/page, data matches+summary carriers/unique total.
- [ ] RED API tests: nested multi-reason dedup and direct carriers, scope/visibility/cross-project isolation, latest decision saved/failed/unknown/accepted, exact pending-question ticket mapping, cursor invalidation without ticket mutation, no provider/file side effects, migration24 rollback.
- [ ] Implement indexed local sources and one consistent read transaction; typed reasons with original IDs/appropriate routes; strict schema and contract parity.
- [ ] Run node --experimental-strip-types --test apps/api/test/attention.test.ts. Expected PASS. task-done same.

### Task 2: Tree carriers, bounded matches and mobile state
**Files:** Modify board-scope.js/board-view.js/hierarchy.js/live.css; create attention.js and attention-model.js, web tests; update build/static allowlist.
**Interfaces:** Consumes Task1 counts and IDs; produces attention filter/carrier links/matched direct routes, mobile direct-column switch.
- [ ] Consult modern-web-guidance before UI work. RED model/browser cases dedup, unaltered columns, safe same-project return, status selection and original state.
- [ ] Implement labelled native filters/radio state selection, bounded stable match pagination, ancestor paths and direct reason actions. Never flatten descendants into ordinary columns.
- [ ] Run npm test. Expected PASS. task-done same.

### Task 3: Navigation persistence, actual evidence and one review
**Files:** Create experiments/dev-29/verify-ui.mjs/README/evidence; update ticket29 and docs.
**Interfaces:** Consumes Tasks1/2, existing native drafts and local activity; produces exact return URL/scroll with retained draft/pending command and evidence.
- [ ] RED actual Edge tests nested grandchild many reasons,390px one-state counts vs unique attention, direct task conversation and reference links, back restores filter/path/scroll/draft, old match page stable during polling.
- [ ] Implement only needed navigation persistence; run actual local browser scenarios. Expected PASS.
- [ ] Dispatch one independent final phase review, then one material RED→GREEN fix pass, no re-review. Record rulings/limits.
- [ ] Run npm run check. Expected PASS. task-done same; continue next dependency-ready work.
