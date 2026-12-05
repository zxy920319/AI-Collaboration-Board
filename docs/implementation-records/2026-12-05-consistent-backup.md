# DEV16 consistent physical backup, isolated restore and startup upgrade

Date2026-12-05 Europe/London. Base3aa435548f05d7334d4e72b61a8aea2475bfbd8f; implementation checkpoints11c480e/05e8b0f/96d2227/5576b31/76665ca. Material fix pass commit4c0f834. Existing authorized codex/dev29-direct-processing branch; no main merge/push.

Local artifact accepted after one independent review and one material RED→GREEN fix pass:38focused backend cases; full323API/45web/14desktop/type/build/docs137operations PASS;9actual desktop window cases and5actual owned server process cases PASS. Evidence and limits: experiments/dev-16/README.md; evidence/review-findings.json, ui-results.json, upgrade-process-results.json; tmp/dev16-review-final-full-check.log and dev16-review-final-ui.log. The API uses frozen migrations1–27 unchanged. No operational authority, replay, provider/model, user directory/profile or real external credential access restored by the tests.

The first two DEV16 local acceptance scenarios have evidence. Full ticket remains in_progress: real installer replacement/uninstall/default data retention, clean Windows, native chooser manual interaction, external media, real provider, production RPO/RTO/retention/power-loss and successful-upgrade manual downgrade remain unaccepted. Logical DEV15 shared distribution-upgrade acceptance remains open.

## Rulings I made (exhaustive ledger extraction)

Ruling: use streaming encrypted user backups with an ephemeral owner-entered passphrase because raw physical SQLite includes sensitive verification/authentication state and native drafts, unlike logical export — protect that physical payload while keeping provider homes/OS credentials separately excluded — cost is forgotten passphrases cannot be recovered and must fail explicitly, never a password sidecar or silent plaintext fallback.

Ruling: use fixed native Node26 online backup and crypto primitives, no dependency installation and no raw main-db copy during WAL — installed runtime reports node v26.13.1 on win32 and online backup function; local official type declarations specify backup rate/progress — cost is compatibility pinned to the bundled supported runtime and mismatched runtimes refuse rather than guess.

Task2 Ruling: publish only a new direct child of the verified private application root; reserve the destination exclusively and write the app ownership marker last — avoids replacing an existing folder and makes incomplete publication refuse normal startup — cost is callers must choose an isolated recovery under that root, not an arbitrary populated directory. Original pending native drafts are preserved in recovered-drafts.json for manual review; the live drafts.json is empty so no browser restoration can auto-retry a command.

Task2 Ruling: inactivate the physical clone directly in one SQLite transaction instead of round-tripping logical export — physical data can exceed the logical10MiB limit, while original rows, authors and insertion order must survive — cost is explicit operational-table policy must be kept aligned with schema changes. Move native bindings/effects/grant/receipt metadata to existing typed readonly recovery history; temporarily remove and recreate only the known binding delete guard inside that clone transaction.

Task3 Ruling: private pre-upgrade recovery points contain a verified frozen-schema SQLite image encrypted with a distinct OS-protected local key, not the portable user payload — native drafts are not migrated and original secrets must remain separately available — cost is these points are explicitly private/local, cannot be imported as portable user archives, and lost OS credentials must refuse rather than promise account continuity.

Task3 Ruling: hold BEGIN IMMEDIATE on the original connection across read-only online capture, source verification, backup sealing, frozen migration and final schema/identity verification; migrate inside that existing transaction and roll back in place on failure — protects original source without replacing a live DB — cost is startup owns a bounded backup wait and other writers are temporarily refused.

Task3 Ruling: retain at most five private pre-upgrade encrypted points and refuse additional upgrades with UPGRADE_RETENTION_LIMIT rather than silently deleting historical recovery material — bounds local accumulation without destructive automatic pruning — cost is owner maintenance is required after five points. Current-schema restarts do not create a new point.

Task4 Ruling: use authenticated parent-child IPC rather than introduce backup HTTP endpoints or send large physical data through the browser — avoids browser-chosen paths, body-size ceilings and password persistence; native file authority stays with a Windows chooser — cost is encrypted backup requires the desktop entry, and interrupted operations require result/file reconciliation rather than automatic retry.

Task4 Ruling: restored workspace is opened only by an explicit owner click in a separate app-owned browser/runtime with fresh authentication; original native drafts are displayed as readonly text and never hydrated into live draft persistence — keeps original pending body/key reviewable without resurrecting commands — cost is manual review/re-entry and fresh external login/grants.

Task4 Ruling: separate implementation checkpoint from the plan final acceptance checkbox (which itself includes the whole-phase review) — dispatch the single reviewer on all four implemented tasks after green full/UI gates, then record Task4 completion only after the material fix pass — cost is no phase acceptance or ticket closure is claimed at the implementation checkpoint.

Final: Ruling: Clean Windows full installation/first-start/collaboration — previous user explicitly skipped clean-machine gate; no clean machine exists — cost: release readiness remains unproven.

Final: Ruling: Installer replacement/uninstall/default retention/explicit deletion — not exercised by direct service processes — cost: cannot claim installed upgrade/uninstall acceptance.

Final: Ruling: Manual native chooser/overwrite/removable/shared volume compatibility — only owned chooser injection was exercised — cost: actual picker and external volume compatibility remain not_run.

Final: Ruling: Real provider/model/external accounts/user-directory collaboration after recovery — no real resources allowed in this phase — cost: true provider recovery and delivery acceptance remain open.

Final: Ruling: Real DPAPI cross-account/cross-machine and external secret backup — portable data backup deliberately excludes external secrets — cost: fresh external authentication required; local point depends on original OS secret.

Final: Ruling: Production-scale24hRPO/4hRTO/daily-weekly retention/power-loss durability — current tests have no production scale/duration/hardware proof — cost: operations/service-level acceptance remains open and cannot infer release compliance.

Final: Ruling: Manual downgrade after successfully committed migration — this phase provides atomic failed-migration rollback plus decryptable private point, no automatic live replacement — cost: manual successful-upgrade downgrade product workflow remains open.

Final: Ruling: macOS/Linux distribution compatibility — Windows is the bounded desktop target — cost: no cross-platform release claim.

Final: Ruling: explicit validation budgets100000graph vertices/500000edges,100000delivery/history rows and bounded cells/metadata are refusal boundaries, not truncation — untrusted64GiB physical files cannot force unlimited JS adjacency allocation — cost: exceptionally large metadata requires a future higher-capacity validator and current backup refuses while original stays intact.

Final: Ruling: preserve readonly draft snapshots as an optional backward-compatible bounded history beside active-at-capture drafts — otherwise the second backup silently loses the first original pending body/key — cost:8MiB/100snapshot/1000record combined cap can require owner review, and all restored drafts still require manual re-entry.

Final: Ruling: reclaim only private flat operations with valid ownership metadata and confirmed dead PID; preserve live/reused PID, unknown files, links and unmarked directories, and never delete a ready recovery target — avoids deleting another operation or owner content — cost: ambiguous leftovers and encrypted external-volume partials may require manual review; no power-loss durability claim.

## Deferred minors (exhaustive)

Final: minor (deferred): M1: reopened dialog can retain disabled controls until reopened again

Final: minor (deferred): M2: unsupported hard-link target volume has only generic failure (exFAT not tested)

Final: minor (deferred): M3: database/draft snapshots have hashes and separate-policy but no individual time intervals

## Material fix evidence

Final: fixed C1 Literal reserved SQLite prefix must reject hidden custom schema — tmp/dev16-review-schema-claims-budget-red.log RED → tmp/dev16-review-schema-claims-relations-budget-green.log GREEN; full suite323API/45web/14desktop/type/build/docs137ops PASS tmp/dev16-review-final-full-check.log.

Final: fixed I1 Clear stopped filesystem workspace claims — tmp/dev16-review-schema-claims-budget-red.log RED → tmp/dev16-review-final-authority-green.log GREEN; full suite323API/45web/14desktop/type/build/docs137ops PASS tmp/dev16-review-final-full-check.log.

Final: fixed I2 Progress-aware startup wait and public failure reasons — tmp/dev16-review-startup-wait-red.log RED → tmp/dev16-review-startup-wait-green.log GREEN; full suite323API/45web/14desktop/type/build/docs137ops PASS tmp/dev16-review-final-full-check.log.

Final: fixed I3 Validate all required startup secrets before migration commit — tmp/dev16-review-startup-secrets-red.log RED → tmp/dev16-review-startup-secrets-green.log GREEN; full suite323API/45web/14desktop/type/build/docs137ops PASS tmp/dev16-review-final-full-check.log.

Final: fixed I4 Validate physical effect/response/historical delivery correlation — tmp/dev16-review-deliveries-red.log RED → tmp/dev16-review-deliveries-green.log GREEN; full suite323API/45web/14desktop/type/build/docs137ops PASS tmp/dev16-review-final-full-check.log.

Final: fixed I5 Validate non-FK photo/proof/descendant dependency relationships — tmp/dev16-review-relations-red.log RED → tmp/dev16-review-schema-claims-relations-budget-green.log GREEN; full suite323API/45web/14desktop/type/build/docs137ops PASS tmp/dev16-review-final-full-check.log.

Final: fixed I6 Recover only verified abandoned temporary backup operations after crash — tmp/dev16-review-interrupted-staging-red.log RED → tmp/dev16-review-interrupted-staging-green.log GREEN; full suite323API/45web/14desktop/type/build/docs137ops PASS tmp/dev16-review-final-full-check.log.

Final: fixed I7 Preserve readonly historical drafts across rebackup/restore — tmp/dev16-review-historical-drafts-red.log RED → tmp/dev16-review-historical-drafts-green.log GREEN; full suite323API/45web/14desktop/type/build/docs137ops PASS tmp/dev16-review-final-full-check.log.

Final: fixed I8 Recheck authority at the final ready marker — tmp/dev16-review-final-authority-red.log RED → tmp/dev16-review-final-authority-green.log GREEN; full suite323API/45web/14desktop/type/build/docs137ops PASS tmp/dev16-review-final-full-check.log.

Final: fixed I9 Bound graph memory and stop at first integrity error — tmp/dev16-review-schema-claims-budget-red.log RED → tmp/dev16-review-schema-claims-relations-budget-green.log GREEN; full suite323API/45web/14desktop/type/build/docs137ops PASS tmp/dev16-review-final-full-check.log.

## Task completion

Task 1: complete (commits 3aa4355..05e8b0f, tests: node --experimental-strip-types --test apps/api/test/backup-crypto.test.ts apps/api/test/backup-capture.test.ts apps/api/test/backup-validate.test.ts apps/api/test/backup-format.test.ts apps/api/test/backup-package.test.ts → ℹ duration_ms 4923.7963)

Task 2: complete (commits 05e8b0f..96d2227, tests: node --experimental-strip-types --test apps/api/test/backup-restore.test.ts apps/api/test/backup-validate.test.ts → ℹ duration_ms 9754.4065)

Task 3: complete (commits 96d2227..5576b31, tests: node --experimental-strip-types --test apps/api/test/upgrade.test.ts → ℹ duration_ms 4676.5931)

Task 4: complete (commits 5576b31..4c0f834, tests: node experiments/dev-16/verify-ui.mjs → PASS expired owner session rejects native backup before the chooser or file operation)

The feature branch remains active for the user-authorized remaining project work; no integration menu, main merge or push is needed at this phase checkpoint. Only this plan workspace is removed after archival; sibling ledgers/worktrees are retained.
