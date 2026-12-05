# DEV16 Consistent Backup and Isolated Restore Implementation Plan

> Required execution: executing-plans, inline, tests before production code. User explicitly opted out of repeated planning questions.

**Goal:** A validated encrypted physical backup taken during WAL writes, isolated inactive recovery, and pre-upgrade rollback without damaging source or destination.
**Spec:** DEV16; FR063/090/105/114; AT033/054/069/078; security operations section5; `2026-12-05-consistent-backup-design.md`.
**Base:** `3aa4355`, existing `codex/dev29-direct-processing` branch. DEV15 formal shared upgrade acceptance remains open while its verified local artifact is consumed.

## Global constraints
- No real profiles/credentials/user project access; only owned temporary databases and browser profiles.
- Freeze historical migrations; explicit schema mismatch refuses before migration/publication. No new PostgreSQL, Docker or developer-tool requirement for product users.
- Passphrase/provider credentials never enter logs, URLs, browser storage, native drafts or unencrypted published backup files.
- No provider action or automatic native command replay during backup, restore or upgrade.
- Any filesystem publication is exclusive; failure never replaces existing source/destination. Verify absolute owned staging paths before recursive cleanup.

## Review Focus
- A WAL backup must be a transaction-consistent image, not main-file copying; attached image bytes and original revisions match its own manifest.
- Authentication failure/truncation/changed header never publishes plaintext, including streaming failures after some bytes have been written.
- Untrusted headers cannot request unbounded KDF memory, huge allocations, path extraction or writes outside the chosen owned target.
- An inactive restore cannot resurrect tokens, grants, managed writers, unknown commands or a misleading accepted delivery.
- Database/draft capture boundaries and source-order evidence stay explicit across concurrent writes and restart.
- Migration/space/publication failures preserve existing source and destination; old code refuses a newer schema.

### Task 1: Validated online capture and sealed physical payload
**Files:** local/backup-crypto.ts, backup-capture.ts, backup-validate.ts, backup-format.ts, backup-package.ts; test/backup-crypto.test.ts, backup-capture.test.ts; experiments/dev-16 evidence.
**Interface:** owned source Store + bounded draft snapshot → SQLite online snapshot → validated fixed payload → exclusively published encrypted backup and non-secret result descriptor.
- [x] RED actual multi-batch WAL/write capture and original counts/hashes/BLOBs, source-after-capture mutation, existing output and late-failure safety.
- [x] RED streaming seal/unseal password/corruption/header bounds/truncation/target collision; no plaintext published and no password sidecar.
- [x] Implement fixed streaming authenticated container, snapshot validation/space/deadline limits and owned cleanup. Focused API/type/docs checks PASS; record evidence and checkpoint.

### Task 2: Isolated inactive physical restore
**Files:** local/backup-restore.ts, backup-state.ts; test/backup-restore.test.ts; strict report models as needed.
**Interface:** explicit original backup/passphrase + new owned target → authenticated isolated staging → schema/content validation → inactive transformations → verified publication/report.
- [ ] RED corrupt body/foreign keys/future schema/missing credential/occupied target and no residue cases.
- [ ] RED actor/epoch/auth/grant/native history/draft inactivation and exact source authors/content/order after close/reopen, including data beyond the logical export cap.
- [ ] Implement transaction-safe clone transformation and fixed-name extraction, no model/profile/URL access. Full backend/type checks PASS.

### Task 3: Startup pre-upgrade backup and safe rollback
**Files:** local/upgrade.ts, store/server startup integration; test/upgrade.test.ts; experiments/dev-16 upgrade probe.
**Interface:** existing owned database + current migration set → private verified pre-upgrade recovery point → atomic migration → ready; failure preserves original data and reports an explicit error.
- [ ] RED actual older schema with source work, injected migration failure, missing original secret and unsupported future schema; preserve prior checksums/data.
- [ ] Implement safe pre-upgrade snapshot, bounded private retention/identity fencing and startup refusal. Never silently replace a live database or auto-continue external work.
- [ ] Full checks and owned process-restart exercise PASS; installer binary replacement remains separately not_run until tested.

### Task 4: Native backup/recovery flow and phase acceptance
**Files:** narrow desktop native bindings/file dialogs, web backup UI/model, static manifest/build, native draft allowlist only for non-secret metadata; experiments/dev-16 verifier/evidence/docs.
**Interface:** explicit native destination/password input, backup result and isolated restore review/report; no terminal required and no passphrase persistence.
- [ ] Read current primary/native form guidance, RED actual create/cancel/wrong-password/nonempty/failure/restart/mobile flows on owned profiles.
- [ ] Implement bounded native authority and explicit results; write execution instructions and evidence limits.
- [ ] Full suite/actual UI pass, one fresh whole-phase review and one material RED→GREEN fix pass, archive decisions/evidence. Update ticket progress without claiming clean-machine/distribution/provider gates passed.
