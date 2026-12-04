# DEV-31 Persistent Backgrounds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Persist the approved photographic workspace, shade and home-cover choices safely across restart.
**Architecture:** Fixed credited catalogue, existing project Background JSON/CAS plus validated scoped attachments, native modal with draft-only preview and staged durable requests.
**Tech Stack:** Existing Node26/Fastify/SQLite/vanilla JS/Edge, existing WebP assets and sharp validation.
**Spec:** 2026-12-04-persistent-backgrounds-design.md; DEV31 FR112/AT076; approved DESIGN.md photo picker.

## Global Constraints
- Freeze migrations1–26; no new dependencies, remote photo search, file-body background fetch, model calls, main merge or push.
- Reuse credited bundled photos/notices and same-project validated attachments. No user-controlled path or source URL becomes CSS.
- Existing solid project values persist unchanged; new photo UI default shade22, range0–65. Covers have no shade.
- Cancel/Escape before Apply causes no upload or applied background write. Unknown results retain original stage/key; no auto replay.
- Canonical task requirements/progress/ownership remain unchanged; provider/release/clean-machine gates stay separate.

## Review Focus
- Foreign attachments, forged catalogue credit, malformed shade/type and asset traversal reject atomically.
- Same-key binary/PATCH response loss cannot upload twice, switch bytes or clear unresolved originals.
- Old picker/file decode callbacks cannot overwrite a newer choice or another project.
- Concurrent project changes preserve the draft and require explicit ETag review rather than silent override.
- Real photos remain readable at390px/zoom without blur or movement; native modal focus/Cancel/close semantics are honest.

### Task 1: Canonical persisted backgrounds and scoped catalogue
**Files:** local/backgrounds.ts, projects.ts/app schema catalogue registration, test/backgrounds.test.ts, strict OpenAPI/prose; existing attachment tests reused.
**Interface:** GET /projects/:id/background-options; Background-kind normalization inside current POST/PATCH project transaction, canonical local resolution and own-project attachments.
- [x] RED API tests fixed catalogue, valid builtins/credits, scoped uploaded attachment, forged/foreign/bad assets, shade limits, CAS/idempotency/restart, unchanged task context/progress.
- [x] Implement small canonical catalogue/resolver and project integration; no historical migration rewrite or remote read.
- [x] Focused API/image/typecheck tests PASS; ledger complete.

### Task 2: Native background picker and actual persistence evidence
**Files:** web/src/backgrounds.js/background-model.js, app.js/index.html/live.css and build/static manifest; native draft whitelist/tests; experiments/dev-31/verify-ui.mjs/README/evidence.
**Interface:** explicit picker with fixed local photos/solid/file; draft-only native preview/shade; upload-then-PATCH stages; exact original recovery and explicit conflict review. Apply repaints workspace/cover and activity refresh.
- [x] Read native-dialog/forms guidance (done at phase start); RED actual browser cases normal preview/Cancel/Escape/focus, credited photo apply/default shade/range/cover/restart, local image validation/no outbound, separate projects and pending/conflict recovery.
- [x] Port confirmed photo visual/interaction into persistent app; copy existing assets/notices, constrain objectURL/CSP and apply only canonical local images. No synthetic image success substitutes for actual decode.
- [x] Actual390px/desktop, reduced motion/no blur/readability and native draft regression PASS.
- [ ] One independent phase review, one material RED→GREEN fix pass, full npm run check; ledger accepted local gates and explicit limits. Continue next dependency-ready work.
