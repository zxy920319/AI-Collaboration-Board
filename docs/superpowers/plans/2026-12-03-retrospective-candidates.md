# DEV-30 Candidate Closure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Useful source-linked proposals receive owner classification/approval, proven platform-original implementation and confirmed ordinary improvement tickets.
**Architecture:** Forward migration26, immutable candidate versions and action links, existing transaction/authorization/context publication, bounded native-draft UI.
**Tech Stack:** Existing Node26/Fastify/SQLite/vanilla JavaScript/Edge.
**Spec:** 2026-12-03-retrospective-candidates-design.md; chapter13; DEV30 FR070–077/096/101/102.

## Global Constraints
- Freeze migrations1–25 and record-layer checkpoint a0479b2; no push/main merge/automatic publication.
- No automatic model, repository/file-body read, execution claim/start, owner approval or external credential reuse.
- Published original remains authoritative; approved/pending/historical/retired proposals do not inject rules.
- Repository change reports remain explicit owner reports pending external verification.

## Review Focus
- Agent cannot approve or forge owner provenance even with read/plan:write and owner cookies.
- Changed proposal/action keys and interrupted HTTP replies cannot duplicate work or silently change confirmed scope.
- Old/archived/cross-project publications cannot count as current implementation; raw draft is never published evidence.
- Applying revisions/merges/retirement is atomic across exact prior versions and actual current original.
- Current context changes only through real originals; ordinary ticket creator keeps active-parent/closure rules.

### Task 1: Source-linked proposals and owner-only publication proof
**Files:** local/candidates.ts, candidate-schema.ts, store/activity/agents/app schema registration; test/candidates.test.ts; strict OpenAPI/prose.
**Interface:** GET/POST /projects/:id/knowledge-candidates; GET /knowledge-candidates/:id; GET .../revisions; POST .../review and .../implementation. Existing retro revision is the immutable source; owner-only classification/proof.
- [x] RED tests proposal source/key/dedup/current grants, agent self-approval denial, approval still pending/no context change, new current original proof, stale/archived/cross-project refusal, source/replacement revision binding, retirement proof/history, migration26 rollback1–25.
- [x] Implement bounded strict schemas, forward-only tables and activity; platform current publication proof, source-labelled repository report pending verification; no speculative model calls.
- [x] Focused API/typecheck PASS; ledger task done.

### Task 2: Ordinary confirmed improvement tickets
**Files:** hierarchy.ts shared create helper; candidates.ts action endpoints; retrospective action projections; candidate/action regressions and strict contracts.
**Interface:** POST /retrospectives/:id/actions with approved candidate_id, action_key, explicit in-scope parent/node and normal Ticket definition. Uses same hierarchy creation semantics inside one command transaction; links immutable source and ordinary ticket.
- [x] RED duplicate/new-key/body conflict, agent unconfirmed denial, invalid/active/outside scope, rollback and ancestor closure invalidation; current accepted artifact required for completion evidence.
- [x] Refactor creator without behavioral change, implement exact action-link dedup, projected report action ETag and separate immutable audit.
- [x] Focused hierarchy/candidate/API regressions PASS; ledger done.

### Task 3: Owner mobile workflow and actual evidence
**Files:** web/src/candidates.js, retrospective detail integration/project navigation, native draft key allowlist, experiments/dev-30/verify-candidates.mjs/README/evidence.
**Interface:** explicit proposal/classification/review/original proof and ordinary-ticket confirmation; immutable source links, bounded list/history, native exact pending recovery.
- [x] Consult web guidance and write actual UI acceptance before implementation.
- [x] Actual390px tests user can find source/assumptions/status/next step; owner approval leaves pending, unpublished/stale proof rejected, new instruction publication changes context, action creation normal backlog and retry dedup; replacement/removal exits current context only through published original.
- [x] One independent whole-phase review, one material RED→GREEN fix pass, full npm run check and actual evidence; ledger acceptance and explicit remaining external limits.
