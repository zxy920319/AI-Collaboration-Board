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

## Task2 isolated inactive recovery

`restorePhysicalBackup` authenticates and streams only the fixed database/draft parts into verified private staging, checks exact schema, migrations, integrity, FKs, original hashes, images, table descriptors and lightweight hierarchy/dependency adjacency. It exclusively reserves a new target under the private app root and writes its ownership marker last. Existing or competing destinations are preserved; the running source is never switched or modified.

Recovery transforms only its clone in one transaction: active executions stop; incomplete assignments clear and epochs advance; sessions and agents become inactive; requests expire; directory/token/login/tool grants, native leases, operational effects and command receipts are removed. Safe original command/key and observation history remains read-only. Rebuilding the clone removes deleted runtime/verifier bytes from SQLite free pages. Original revisions, image bytes, authors and event/message insertion order remain intact across reopen, including a database draft larger than10MiB. Original pending native drafts live only in `recovered-drafts.json` for manual review; the live draft file is empty. Fresh authentication is explicitly required.

Four recovery cases and four snapshot-validation cases pass in `tmp/dev16-backup-graph-green.log`; original missing module, graph acceptance and deleted-byte failures are recorded in `tmp/dev16-backup-restore-red.log`, `tmp/dev16-backup-graph-red.log`, and `tmp/dev16-backup-restore-residue-red.log`. The earlier type/FK fixture failures were corrected in test setup, not hidden. Whole-phase review, native UI and startup upgrade rollback remain open. No real credentials/provider calls/installer upgrade evidence is claimed.

Task2 full regression305API/45web/10desktop/type/build/docs137operations PASS (`tmp/dev16-task2-final-check.log`). Twenty focused backup/validation/restore cases are present. Task2 backend artifact accepted; native UI, startup upgrade and final review remain open.

## Task3 startup upgrade protection

Startup now checks frozen existing schema/checksums and required original credentials before migration. An older supported database is protected by a write fence while a verified online SQLite snapshot is encrypted into a private, local OS-key recovery point. Frozen migrations and final identity/schema validation commit together; injected DDL/data or identity failures roll back the original in place. No live database replacement or provider action occurs. Five retained points is a hard maintenance limit; no automatic deletion. Current-schema restart creates no point. The private point is not a portable backup and original provider/OS secrets are not packaged.

Six focused startup tests pass (`tmp/dev16-upgrade-focused.log`). The actual built server process probe passes four cases (`evidence/upgrade-process-results.json`): old schema26 upgrade, second restart, decryption of the old source with its own OS-protected local key, and missing original token pepper refusing before listen. All data/keys/processes belong to temporary fixtures. Installer binary replacement and real provider acceptance remain `not_run`. Run `node --experimental-strip-types experiments/dev-16/verify-upgrade-restart.mjs` after building.

Task3 full regression311API/45web/10desktop/type/build/docs137operations PASS tmp/dev16-task3-full-check.log; actual built-process4cases PASS. Native UI, final whole-phase review and installer replacement remain open.

## Desktop use and Task4 evidence

1. Open the desktop workbench, then choose **加密备份与恢复** on the project home. Enter a passphrase of at least12characters twice, choose the output in the Windows save dialog, and wait for the saved result. Existing files are refused; choose a fresh name. Keep the passphrase separately: it cannot be recovered.
2. Enter the original passphrase under recovery and select the original `.acb` file. Recovery creates a verified inactive independent copy under the private app data root; it never replaces the running workspace. Database and native drafts were separately captured. Provider homes/OS secrets are not portable.
3. Review the retained draft text before explicitly opening the independent copy. Old login/directory/tool grants and executions stay inactive; live drafts are empty. Establish any required external login and directory grants yourself before future work.
4. After interrupted/reloaded processing, use **核对本机恢复结果** first and check the selected backup location. An unknown response never triggers automatic retry. Completed independent reports survive process restart.

Native backup works only through the marked desktop profile and private parent-child channel; the browser supplies neither filesystem paths nor executable names. Current owner session is verified before choosing files and before final publication. Password fields clear before the chooser and on close; app drafts and browser local/session storage do not contain the passphrase. App-owned browser preferences disable password saving/autosignin.

Actual mobile-width desktop9cases pass in `tmp/dev16-backup-mobile-feedback-green.log` / `evidence/ui-results.json`; screenshot `evidence/backup-restored-mobile.png`. Native chooser is injected to exact owned test paths; the real Windows file-dialog interaction remains untested. The actual owned subprocess upgrade probe is separate. No real provider/model/user project/profile access. Final post-authority full regression and one whole-phase review remain pending.

Task4 implementation full regression314API/45web/13desktop/type/build/docs137operations PASS tmp/dev16-task4-full-check.log; final actual desktop9cases PASS tmp/dev16-task4-final-ui.log. Whole-phase acceptance review/fix pass remains open.

## Phase local acceptance after one material pass

One fresh independent review found1Critical/9Important/3Minor. All10material findings are fixed with RED→GREEN evidence in `evidence/review-findings.json`; no second review. Complete gate323API/45web/14desktop/type/build/docs137operations PASS (`tmp/dev16-review-final-full-check.log`), actualUI9PASS (`tmp/dev16-review-final-ui.log`), actual owned process5PASS (`tmp/dev16-review-upgrade-process-green.log`). Backend focused38cases. The first two ticket scenarios now have local proof; installer/uninstall/clean machine and production operations gates remain open.

Recovered filesystem claims are released and the same workspace can be explicitly reassigned/restarted. Exact schema rejects lookalike reserved names; relationship/delivery and allocation boundaries refuse contradictions. Startup readiness validates all token material before migration commit, native progress supports a bounded five-minute upgrade window and preserves public reasons. Confirmed dead-PID private stage/target/upgrade-partial cleanup runs on next startup; active or ambiguous content is preserved. Readonly draft history survives a second backup/restore with new live drafts (combined8MiB/100snapshots/1000records; live file remains2MiB).

Deferred minors: closing/reopening a dialog during an in-flight operation can require one more reopen to enable controls; non-hardlink/removable target compatibility has a generic failure and was not tested; database/draft snapshots lack individual capture-time intervals. Full decisions, their costs, and explicitly untested gates are archived in `docs/implementation-records/2026-12-05-consistent-backup.md`.
