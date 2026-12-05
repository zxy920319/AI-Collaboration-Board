# DEV16 consistent physical backup — in progress

2026-12-05. Consumes the verified local DEV15 artifact at3aa4355 and DEV21 bounded shell evidence; clean-machine/distribution/provider gates are not waived.

## Current owned evidence

Seven focused tests pass:4 streaming authenticated-file tests and3 actual SQLite online-capture tests. SQLite is in WAL mode with automatic checkpoints disabled. The online backup runs in multiple batches while related project rows are transactionally updated, captures the original attachment BLOB, then seals/unseals the captured database and checks integrity, foreign keys, matching related versions and all27 migration rows. Later source updates do not alter the captured image. No live WAL/main-file copying is used.

Wrong/missing passwords, changed headers/body, truncation and invalid KDF bounds refuse without publishing partial plaintext. Existing targets and publication races are preserved. Injected late failure and capture failure clean only owned temporary files; insufficient destination space refuses before creating a snapshot. All inputs are owned test data under temporary directories. Passwords never become sidecar files or native drafts. Typecheck passes.

## Explicitly unfinished

`backup-capture.ts` is an internal PRIVATE raw SQLite staging primitive, not a user-export endpoint. `backup-crypto.ts` seals an opaque file; it is not yet a complete framed database/draft/manifest backup package. The app's backup capability remains disabled. Complete manifest/immutable-source validation, bounded draft capture, isolated inactive restore, credentials/grant fencing, upgrade pre-backup/rollback, native UI and the whole-phase independent review remain pending. A decrypted test image is opened read-only for verification, never started as an active workspace.

No existing user data, real provider, browser profile or native credential store is accessed. No full DEV16/AT033/054/069/078 or release completion claim.

Run from the root:

```
node --experimental-strip-types --test apps/api/test/backup-crypto.test.ts apps/api/test/backup-capture.test.ts
npm run typecheck
```

Plan: `docs/superpowers/plans/2026-12-05-consistent-backup.md`. Focused logs: `tmp/dev16-capture-seal-checkpoint.log`, `tmp/dev16-backup-types-green.log`.

Partial foundation checkpoint full regression292API/45web/10desktop/type/build/docs137operations PASS (`tmp/dev16-primitives-full-check.log`). This does not complete Task1 or enable backup in the product.

## Task1 completed components (final regression pending)

Physical snapshot validation now checks exact current schema/migration checksums, every actual table count, integrity/FKs, immutable original hashes, and attachment size/SHA/decoded metadata. A missing historical per-record checksum is reported as unavailable, never invented. Fixed-parts payload framing carries database, bounded owner-native drafts and a strict manifest; it contains no extraction filenames and refuses extra paths, truncation or changed source bytes. `createPhysicalBackup` composes online capture, validation, draft-owner checks, framing and streaming encryption, exclusively publishes only ciphertext, and removes only its verified owned private stage. Permission is rechecked before publication. Existing source/destination remain intact on all tested failures.

Fifteen focused cases pass, with strict typecheck. Framed/encrypted generation is backend-only at this point; native UI, isolated inactive physical restoration and upgrade rollback remain unimplemented. Raw/decrypted test images are read-only verification material, not running workspaces. The app backup capability remains disabled.

## Task1 local checkpoint accepted

Current complete regression300API/45web/10desktop/type/build/docs137operations PASS (`tmp/dev16-task1-full-check.log`). Fifteen focused backup cases pass (`tmp/dev16-task1-focused.log`). Online capture, closed-snapshot/schema/source/image validation, bounded fixed database/draft/manifest framing and encrypted exclusive publication are implemented together. Private staging is removed on success and tested failures. This accepts the Task1 backend artifact for Task2, not the whole DEV16 ticket or product backup UI. Restore inactivation, upgrade rollback, native flow and final whole-phase review remain open.
