# Local foundation implementation plan

> **For agentic workers:** Use executing-plans for inline implementation, with test-driven-development and verification-before-completion.

**Goal:** Replace the PostgreSQL-only startup with authenticated loopback SQLite storage, then introduce real project services without claiming unimplemented board/provider behavior.

**Architecture:** Keep Fastify; use Node's bundled SQLite through DatabaseSync. Separate migrations/store, local security, OS-private filesystem/credentials, and domain routes. Preserve the existing probe-only buildApp for isolated health tests; the actual server always starts the authenticated local application.

**Tech Stack:** Node26.13.1 (compatible24), TypeScript7, Fastify5, node:sqlite, Windows DPAPI/private ACL.

**Spec:** DEV-22, DEV-01, docs/07-security-ops.md and contracts/openapi.json at baseline0.14.

## Global constraints

- Only127.0.0.1; random port0 default; no LAN configuration or forwarded identity.
- Bootstrap is one-use and short-lived, never in URLs/logs; CSRF nonce tied to cookie, strict Host/Origin checks.
- Session idle7days / absolute30days; one persisted owner; no public registration or payments.
- Package-external SQLite; transactional numbered migrations, foreign keys, WAL, busy timeout, refuse future schema.
- Provider credentials never enter browser, project body, logs, exports; explicit directory grants and canonical containment.
- No destructive modification to pre-existing work; no commit of the user's dirty documentation.
- User explicitly skipped the clean-machine scenario on2026-12-01: keep not_run, permit this development tranche; no release waiver inferred.

## Review focus

1. Restart must preserve data and valid sessions; expired/revoked sessions rejected before conditional reads.
2. Interrupted migration must roll back DDL/data/version and retry; future schema must not be written by older app.
3. Forged Host/Origin and stolen bootstrap without CSRF cookie must fail without consuming valid pairing.
4. Directory symlink/junction and traversal must not escape authorized roots; revoked grant immediately fails.
5. Same idempotency key with changed project input must conflict; stale ETag must not overwrite data.

## Task1: SQLite store and migration framework

Files: apps/api/src/local/store.ts, apps/api/test/store.test.ts.

Produces openStore(filename), migrate(database,migrations), Store.db/identity/close; migrations versioned with content hashes and BEGIN IMMEDIATE. Identity uses singleton row and UUIDs. No previous application database exists; do not convert PostgreSQL credentials automatically.

- [x] Write file-backed tests for restart identity/data, FK/WAL/lock settings, migration rollback/retry and future-version refusal; observe RED.
- [x] Implement smallest store and migrations; observe GREEN for the full suite.

## Task2: secure local application and startup

Files: apps/api/src/local/app.ts, apps/api/src/config.ts, apps/api/src/server.ts, apps/api/test/local-app.test.ts, apps/api/test/config.test.ts.

Consumes Store; produces buildLocalApp({store,pairingCode,clock?,testPort?}) and runtime startup. Match /auth/csrf, /local/bootstrap and /local/app envelopes and strict schemas. Persist only hashes of owner session; all business routes authenticated. Actual bootstrap obtained via stdin from native launcher; never environment or stdout secret. Development invocation requires a local launcher, not console printing of pairing code.

- [x] Write tests for pairing/replay, cookie/CSRF, Host/Origin/LAN, expiry/revocation/restart, unpaired reads and no secret in errors; observe RED.
- [x] Implement guards, persisted sessions, LocalApp capabilities=false for unimplemented features and random-port configuration; observe GREEN.

## Task3: native security primitives

Files: apps/api/src/local/files.ts, apps/api/src/local/secrets.ts, apps/api/test/local-files.test.ts, apps/api/test/local-secrets.test.ts.

Produces grantDirectory/readGrantedFile/revokeDirectory and OS-protected SecretVault. Native-only functions, no arbitrary browser path or shell API. On Windows protect data root ACL for current SID and SYSTEM, DPAPI CurrentUser encrypted files; other OS fails closed until native implementation.

- [x] File-backed tests for traversal, junction/symlink, revoked grants, read limits; real DPAPI encrypt/decrypt with no plaintext in stored bytes; observe RED.
- [x] Implement canonical containment and fail-closed paths, private data root and vault; observe GREEN. DPAPI/ACL requires a real Windows check outside execution sandbox, no administrator elevation.

## Task4: project business service

Files: apps/api/src/local/projects.ts, apps/api/test/projects.test.ts.

Consumes authenticated Store and owner; produces strict GET/POST /projects and GET/PATCH /projects/:id, matching ProjectCreate/Patch/Response schema, immutable unique key, version ETag, idempotency scoped to workspace+actor+operation and project. Transactions include idempotency record, no seed tasks. UI integration is a separate completion requirement of DEV-01 and must not be marked done merely from routes.

- [x] Write real SQLite HTTP tests for duplicate key, restart, stale If-Match, missing If-Match/key, replay vs payload mismatch, two-project isolation, archive/restore; observe RED.
- [x] Implement routes and transaction service; observe GREEN.

## Verification and delivery

- [x] npm run typecheck; npm test; npm run build; npm run docs:check.
- [x] Real loopback request and restart probe with isolated database; record native ACL/DPAPI test and migration failure/retry evidence.
- [x] Review changes against the five review cases, fix actual findings with regression tests.
- [x] Update evidence reports to record the user's clean-machine skip, distinguish spike evidence from production feature completion, and state remaining UI/business ticket work honestly.

## Execution ledger

2026-12-01 Ruling: work in-place on codex/dev21-dev23-local-foundation, preserving all dirty specification files; no extra worktree, so all evidence remains in the user's shared workspace.
2026-12-01 Ruling: clean-machine test skipped at user's request, not passed; this unblocks development only.

2026-12-01 Task1 complete: SQLite restart identity, FK/WAL/lock settings, migration rollback/retry/checksum/future-version and lock-boundary regression pass.
2026-12-01 Task2 complete at backend scope: protected /api/v1 bootstrap/session/logout, strict body types, locale ETag and native stdin runtime pass.
2026-12-01 Task3 complete at Windows primitive scope: exact root/child DACL, DPAPI, actual opened-handle containment and revoked grants pass. Native picker UI remains unavailable.
2026-12-01 Task4 service complete: project CRUD, immutable keys, archive/restore, durable idempotency, stale ETag, created-time pagination and cursor TTL pass. DEV-01 UI is deliberately not marked complete.
2026-12-01 Final independent review: six important findings addressed; regression suite20/20. Other findings (body coercion, pagination/ETag, null solid color) also fixed with regression checks. API contract prefix is /api/v1 and owner cookie is session.
2026-12-01 Ruling: preserve existing file ownership while replacing only DACL; requesting WRITE_OWNER caused real startup failure, and ownership change is unnecessary for private access. Exact current-SID/SYSTEM ACL plus rejection of reparse points is retained.
2026-12-01 Ruling: do not mark whole DEV-01 done or start DEV-02 until actual Projects UI is connected; backend progress alone does not satisfy its UI acceptance.
