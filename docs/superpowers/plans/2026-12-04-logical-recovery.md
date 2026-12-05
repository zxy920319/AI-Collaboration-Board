# DEV-15 Logical Export and Isolated Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Export complete non-secret logical work and restore only into an empty local workspace with actors stopped and links intact.
**Spec:** 2026-12-04-logical-recovery-design.md; DEV15; FR062/063/103/114; domain section12/security section4.
**Architecture:** Explicit table inventory and strict DTO collections → synchronous snapshot export → pure bounded preflight → revalidated transactional inactive restore → native review UI.
**Tech:** Existing Fastify/SQLite/vanilla JS/native drafts/sharp. No new dependencies or external service.

## Global Constraints
- Freeze migrations1–26; any new migration is forward-only. No populated workspace replacement/merge, live data cleanup, provider call, main merge or push.
- Match documented schema2 and owner auth/Origin/CSRF/no-store policies; import body cap10MiB, ordinary cap unchanged. No arbitrary JSON passthrough or silently missing tables.
- Credentials, verifier/prefix/pepper/cookie/actual directory roots/effective leases never enter the package. Imported identity/history never grants permissions.
- Source bytes, authors/proof links and immutable history survive; recovery never automatically replays saved/unknown work.
- No destructive recovery against user data; test only owned temporary databases/profiles. DEV16 physical backup remains separate.

## Review Focus
- Omissions among candidate/retrospective revisions, imported Spec source, tool revisions/reports, original decision/delivery/provider correlation and background bytes.
- Freshly recomputed malicious manifests still fail semantic/reference/cycle/image checks.
- Preview changes no business data; Apply independently rechecks hash, target, every invariant and transaction boundaries.
- Failure and same-key replay never leave partial restored rows or reset the active local owner's identity/session.
- No secret/live authorization restoration or automatic provider action; historical identities/paths/threads are evidence only.
- Unknown Apply keeps exact original bundle/key through native restart; no silent substitution, duplicate restore or false rollback claim.

### Task 1: Strict complete collection contracts and table coverage
**Files:** local/export-schema.ts/export-inventory.ts; tests/export-contract.test.ts; strict OpenAPI/domain/security prose.
**Interface:** version2 ExportBundle/ExportPayload includes every current logical/history collection with exact required schemas and manifest enum parity. Inventory declares representation/exclusion for every actual non-internal table and credential column.
- [x] RED missing candidate/source/revision/history fields and table coverage/schema parity; add typed definitions and intentional exclusion policy.
- [x] Validate ref closure with all domain modules registered; no free JSON placeholders or migration rewrites. Docs/type/focused tests PASS; record evidence.

### Task 2: Complete snapshot JSON and project Markdown exports
**Files:** local/export-read.ts/export-project.ts/exports.ts; tests/exports.test.ts; API registration.
**Interface:** GET /workspace/export and GET /projects/:id/export use explicit pure DTO mapping, full graph, exact current/archive/history content and original validated image bytes with deterministic count/hash manifests; project Markdown readable but not a restore substitute.
- [x] RED rich real SQLite fixture covers every table policy, history/candidates/proofs/image/context/session/decisions/tools, secret sentinels, selected-project isolation and authorized no-store reads.
- [x] Implement synchronous read snapshot and bounded serialization; no internal HTTP or filesystem/URL reads. Missing/corrupt source refuses without truncating. Type/API/docs PASS.

### Task 3: Pure preflight and inactive transactional restore
**Files:** local/import-validate.ts/import-graph.ts/import-apply.ts; tests/imports.test.ts; forward migration and historical provenance storage as needed.
**Interface:** preview(bundle) returns canonical hash/count/warnings/can_apply; Apply({preview_hash,import_bundle}) revalidates in one command transaction against empty target, returns report/count transformations with original-key replay.
- [x] RED schema/count/hash/reference/scope/cycle/ID/attachment corruption/size/version/nonempty tests and rich round-trip all logical collections.
- [x] RED mid-insert rollback and owner preservation; historical identity permissions, epochs, blocked/stopped execution, inactive sessions/expired requests/unknown deliveries/no claims/no provider effects.
- [x] Implement strict validators and topologically ordered inserts with constraints active; add forward-only schema if required; preserve exact historical authors/proofs. Full backend/type/docs tests PASS.

### Task 4: Native export/recovery review and actual acceptance evidence
**Files:** web/src/recovery.js/recovery-model.js, app/index/css/build/static manifest, narrow draft schema/tests; experiments/dev-15/verify-ui.mjs/README/evidence.
**Interface:** explicit download and empty-target bounded JSON file chooser, pure preflight, transformation review, original staged Apply/reselect recovery; no auto-send/provider work.
- [x] Read current native file/form guidance; RED actual download/file/preview/Cancel/Apply/invalid/nonempty/response-loss/native-restart/mobile cases.
- [x] Implement native review/status/focus and exact original recovery; no large binary native JSON or broad CSP grant.
- [x] Full check and actual round-trip UI PASS; one fresh independent phase review, one material RED→GREEN fix pass, archive ledger/local evidence and explicit separate gates.
