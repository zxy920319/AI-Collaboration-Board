# DEV-26 project tool manifest and session environment reports

Execute inline with TDD against FR109, DEV-26, domain section 11 and AT073. DEV-07 and the actual DEV-23 adapter experiment provide prerequisite evidence. DEV-08 must use this gate before claiming an executable task.

## Tasks

- [ ] Versioned, immutable per-project tool manifest history. Fixed versions/content SHA-256, source/purpose/required/applicable adapters. Owner-only mutation and source credentials rejected; no download or tool launch from a read.
- [ ] Authenticated session environment reports and explicit owner attestations, separately recorded observed version/checksum/availability/authentication. Derive required readiness rather than accepting a ready boolean. Current manifest changes invalidate previous reports and context.
- [ ] Explicit sync command records download/install/auth/readiness separately. Existing-project authorization is checked, never trusted from an enum alone. Unsupported native sync returns a durable gap without networking, installation or fabricated OAuth success. Already matching reported tools need no download.
- [ ] Owner UI for requirements and per-session comparison, saved drafts/conditional edits and real restart evidence. Native provider probing/sync success remains capability-gated until the real adapter supports it.

## Interface rulings

FR109 explicitly says sessions report actual versions. Add a session-bound tool-report endpoint; its provenance is session_reported, or owner_confirmed for an explicit human report. It is never machine_verified. No report means unknown, not installed/ready. MCP auth is a separate enum, never a secret input or inferred from model login. The current unbound provider has no native synchronizer, so an explicit attempt records unsupported instead of pretending it installed anything. Manifest registration alone grants no filesystem/network permission.

ToolManifestUpdate currently reuses a read DTO requiring client id/etag and omits purpose/adapters. Add an input DTO with optional existing id, server-created new IDs and server-computed ETags. Add explicit history and report/readiness read contracts; individual reports are immutable and can only attest their authenticated session. Whole required/optional/applicable semantics and report provenance are part of the computed result.

## 2026-12-01 evidence

Core manifest/report/grant lifecycle and owner UI implemented. Migration 11 creates immutable manifest/report history, migration 12 adds revocable sync permissions without rewriting migration 11. Actual browser probe: 7 pass, native synchronizer/OAuth success not_run. Controlled real file SHA-256 is submitted through an authenticated session credential; provenance remains session_reported. Native drafts, old manifest and report history survive an actual service/browser restart. Network tripwire receives zero requests.

Independent review found three P2 issues, fixed in one pass with RED→GREEN: mutable version strings (`tools.test.ts`), wrong grant ETag on revoke rebase (actual two-client browser race), manifest/readiness revision race (`web/test/tools.test.mjs`). Full check passes: 57 API + 5 web + 1 desktop tests, typecheck/build/docs (107 operations). Native sync success stays unsupported and does not claim installation or authentication. Owner is responsible for a truthful manual environment report; it is not machine verification.

Ruling: permissions created by this phase must have an explicit revoke lifecycle — persistent authorization without revocation would leave owner unable to withdraw it — two new API operations and migration 12 added.
