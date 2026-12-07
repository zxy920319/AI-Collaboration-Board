# Upgrade-point management implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans inline. No implementation agents; one fresh final reviewer for this whole phase.

**Goal:** Give capped/private pre-upgrade points a safe native archive and isolated recovery path, preserving original data and user-manual acceptance boundaries.
**Spec:** `docs/superpowers/plans/2026-12-06-upgrade-point-management-design.md`, existing DEV16/17 recovery constraints, current strict physical restore and `docs/2026-12-06-manual-verification-handoff.md`.
**Stack:** TypeScript/Node filesystem/SQLite/OS vault, existing physical backup format/crypto, desktop Node and native Windows Forms, controlled Node tests.

## Constraints and review focus

- No real provider/account/model, user directory, product installation/clean-machine test, merge/push/publish. Only owned test data/controlled native decisions and authorized branch. User audit untouched.
- No automatic backup pruning or overwriting current workspace. Archive preserves selected point bytes in a verified private sibling area before releasing the active slot; source generation/collision checks and retry must preserve all competing files.
- One callback-scoped process lease fences startup upgrades and manager actions, never a business-database transaction across user interaction. A tiny independent frozen-schema lock DB holds only the kernel advisory lease, automatically released on process exit; malformed/reparse locks fail closed, no PID-file deletion. Released manager methods must reject.
- Recovery uses the original vault key only after explicit native choice, authenticates ciphertext and exact source descriptor/frozen migration schema/identity, then reuses normal isolated inactive restore. No key recreation, secret/UI/log leakage, live authorization activation or native draft invention.
- Native selection contains IDs/location/ETag, never caller-chosen filesystem paths. Cancel does nothing; retry is explicit; known-error menu cannot silently resume provider. Bilingual guidance and database-only draft limitation remain visible.
- Actual native manual interaction, installed-product upgrade/uninstall, clean Windows and production recovery stay user_manual_review/not_run; controlled tests cannot close whole DEV16/17 or release.

### Task 1: Lease and bounded native point catalogue

**Files:** create `apps/api/src/local/upgrade-lease.ts`, `upgrade-points.ts`, `apps/api/test/upgrade-points.test.ts`; bounded edit `upgrade.ts` startup lease. No schema migration/HTTP route.
**Interfaces:** `withUpgradeLease(root, run)` protects private root with a dedicated empty frozen-schema advisory-lock DB and uncommitted PID/nonce; `withUpgradePointManager(root,{backupKey},run)` gives callback-scoped list/archive/restore methods, all unavailable after release. List offers exact UUID point IDs, active/archived location, generation ETag, schema/date/size summary; report paths derived internally, closed original metadata and regular files only.

- [x] RED tests list real encrypted original points; manager lease denies concurrent manager/startup and releases after throw; abrupt owner-exit/malformed/symlink lock safety; source changes/forged metadata/unknown files fail or warn without writes. Missing modules fail first.
- [x] Implement focused lease/catalogue and startup fencing. Run `node --experimental-strip-types --test apps/api/test/upgrade-points.test.ts apps/api/test/upgrade.test.ts`; expect scoped catalogue/lease and existing upgrade protection pass. Commit checkpoint.

### Task 2: Explicit archive that frees an active slot without losing backup bytes

**Files:** `upgrade-points.ts`, `upgrade-points.test.ts`, bounded shared backup staging cleanup names/helpers if necessary.
**Interfaces:** manager.archive({id,location,etag}) requires current exact selection; verified archived copy is published before old active links are released. Existing identical copy allows completion/retry, differing copy refuses. No arbitrary path or deleting unknown files.

- [x] RED five failed upgrades reach cap; explicitly archiving one allows next upgrade while its archive remains byte-identical. Inject copy/publication/source-change failures and destination conflict, verify original point/current DB remain; repeat exact archive is safe.
- [x] Implement archive under lease with closed marker/filename containment, bounded metadata/hash checks, no automatic data pruning. Run points+upgrade+backup staging tests; expected all pass. Commit checkpoint.

### Task 3: Recover a private point into a new inactive copy

**Files:** `upgrade-points.ts`, focused tests; bounded `backup-format.ts` optional UUID backupId and staging support if necessary.
**Interfaces:** manager.restore(selection) fetches original key lazily, never creates one; validates actual private point and source identity, generates temporary normal backup with original point ID and empty drafts, calls restorePhysicalBackup to fixed recovered-UUID target. Current DB/secrets/drafts and original points untouched.

- [x] RED real encrypted old point restores latest isolated inactive database with matching source point ID; absent/wrong key, ciphertext/report/schema/identity tamper and occupied target refuse without source/current changes. Verify empty recovered native drafts and clear returned database-only policy.
- [x] Reuse existing strict restore pipeline, no current workspace switch or authority replay. Run points/historical/physical backup/upgrade suites and typecheck; expected all pass. Commit checkpoint.

### Task 4: Native startup recovery flow

**Files:** create `apps/desktop/upgrade-recovery.mjs`, native dialog support as needed; edit `launch.mjs` and guidance; add `apps/desktop/test/upgrade-recovery.test.mjs`.
**Interfaces:** a testable startup controller takes start/open/manage callbacks; known upgrade/recovery errors can open native-only management session, then retry only on explicit choice. Native Windows dialog passes bounded metadata/action and defaults cancel; original key stays in Node vault boundary. A ready recovered child may be explicitly opened for this launch after canonical marker/report validation, with no persisted default switch or automatic activation. No HTTP/browser bridge.

- [x] RED controlled startup cap→menu→explicit archive/recover→retry; cancellation never reruns start, clean startup never opens menu, unknown error preserved, no provider calls, deferred operations rejected after session. Test raw native-result schema/selection validation and bilingual error/draft guidance.
- [x] Implement native Forms chooser/private pipe, callback controller and launch wiring. Run desktop suite, points/upgrade suite and build; actual manual dialog/installer remains not_run. Commit checkpoint.

### Task 5: Independent local acceptance and manual handoff

**Files:** `experiments/dev-16/README.md` and bounded point evidence, DEV16/17 progress, archive `docs/implementation-records/2026-12-06-upgrade-point-management.md`, plan/ledger.

- [x] Run full `npm run check`, 10Python contract tests and bounded point/desktop evidence; record actual source/counters/manual limits.
- [x] One fresh read-only phase review using all global constraints verbatim; re-grade findings, one RED→GREEN material fix pass if needed and green suite. No re-review. Preserve all rulings/minors/declined boundaries.
- [x] Commit local acceptance/archive and remove only this phase workspace. Retain branch and user audit. Continue remaining reproducible code/contract gaps; provider/install verification stays manual, no blanket software-ticket closure.
