# References and local attachments implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. One final independent review, then one RED→GREEN fix pass.

**Goal:** Deliver traceable project references, authorized local source checks and restricted local image copies with actual evidence.

**Architecture:** Extend the existing local Fastify/SQLite transaction and authority model. Keep source metadata, immutable validated image bytes and published requirements distinct. Reuse native directory grants and durable form drafts.

**Tech Stack:** Node26.13.1, TypeScript, Fastify5.12.8, SQLite, Windows native handle verification, sharp0.35.6, existing vanilla browser UI/Playwright.

**Spec:** `docs/superpowers/plans/2026-12-02-references-attachments-design.md` and `AI-Collaboration-Board-Docs/docs/tickets/dev-27.md` (FR110/AT074).

## Global constraints

- No background URL fetch, arbitrary path authorization, full-book ingestion or private chat capture.
- Original content/conditions must survive; references never become Instructions. Explicit same-project associations only.
- JPEG/PNG/WebP≤10MiB, full decode, bounded pixels/frames/concurrency. Metadata is not decode evidence.
- Strict owner/Agent project scope, ETags/428/412, stable bounded pages, authority before replay and transaction commit.
- Migrations1–21 frozen; migration22 only. Keep unrelated dirty work; no commit/push/publish.
- Failures preserve input; report not_run honestly. No dependency on DEV24 OS configuration or provider authentication.

## Review focus

Spoofed image signatures/truncated later frames; local junctions/revoked grants; cross-project attachment/reference/association IDs; lost upload response and rollback; references changed while an editor or current context is open.

## Tasks

### Task 1

- [ ] source metadata and native containment. RED tests for reference CRUD/paging/ETags/replay/read-scope, no URL fetch, same-project associations and native available/missing/traversal/junction/revocation. Add `references.ts`, `references-schema.ts`, extend `files.ts`/`native-file.ts` for handle-only inspection; migration22. Wire app and Agent read-only route allowlist. Extend existing contract schemas (bounded fields, optional local_source and associations, explicit availability/check timestamp) and add explicit check-source route. GREEN focused tests, including migration rollback.
### Task 2

- [ ] restricted image copies. Pin dependency, RED actual decode/type/mismatch/truncation/byte/pixel limits and owner-only reads/cross-project links; implement `image.ts` and upload/get handlers. Validate/decode outside transactions, reauthorize before committing exact bytes/hash/BLOB atomically; immutable rows and bounded concurrent decodes. Replay returns same image, not a second copy; corruption/missing produce explicit failure. GREEN API/image tests.
### Task 3

- [ ] connect context and source attribution. RED explicit association IDs only in context and imported draft source retention, no draft publication/Instructions mutation/Agent leak. Validate imported reference project and active state, include associated reference IDs in context deterministically. Keep source bytes and publication flow unchanged. GREEN context/Spec regression tests and contract/docs checks.
### Task 4

- [ ] usable project page and actual evidence. Run Modern Web Guidance before client code, add `references.js` independent page through existing `section` routing with native durable metadata drafts, original-key replay/conflicts, explicit native folder/relative-source check and file upload; no binary in draft/localStorage. Validate response envelopes. Add styles/manifest/build entries. Actual desktop and390px save/edit/restart/denied source/corrupt upload/valid images/book-source/no-fetch evidence. Run full check and affected real UI regressions; one independent review and one fix pass. Preserve not_run dependencies and evidence paths in ticket/ledger.

Pre-flight: Task1 reference IDs/authority feed Task2 attachment links and Task3 context/source attribution; Task4 uses these exact contracts. Existing Spec import rejects every source_reference_id until Task3. Existing ContextContent.reference_ids is empty until explicit associations. Native directory picker is provided by DEV24 native routes but does not require Codex startup or Windows sandbox setup. BLOB storage is a deliberate internal-contract update, not a general file host.
