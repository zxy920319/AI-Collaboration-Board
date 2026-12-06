# Review reliability fixes implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans inline. No implementation agents; one fresh final reviewer for this phase only.

**Goal:** Fix historical physical restore, permanently poisoned draft flushes and clean-source check ordering without changing product acceptance semantics or running user-manual environments.
**Spec:** `docs/superpowers/plans/2026-12-06-review-reliability-fixes-design.md`, existing backup/source preservation/draft/CI requirements and `docs/2026-12-06-manual-verification-handoff.md`.
**Stack:** TypeScript/Node SQLite/owned encrypted archives, plain JS/Node tests, npm build/check and existing docs gates.

## Global constraints and review focus

- No real provider/account/model, user directory, installation/clean-machine validation, merge/push/publish. Only owned temporary data and existing authorized feature branch; user audit file untouched.
- Historical database is authenticated, hash/schema/migration-checksum validated BEFORE migration. Only private throwaway staging migrates; future/hostile schema and inconsistent manifests refuse; current-version strict shapes stay strict. No original archive/current workspace writes or authority activation.
- Failed draft values remain available; flush cannot turn a failed save into success by forgetting it. Retry uses latest exact value, successful/failed obsolete writes cannot replace a newer entry, pending command identity unchanged, persistent failure still blocks unsafe leave.
- Fresh-source build evidence must not use inherited compiled output. State dependency installation/reuse honestly; no fresh environment/install/provider acceptance inferred.
- No broad state-machine/authorization rewrite or automatic backup pruning. Record all review limitations/minors, one material fix pass, no re-review.

### Task 1: Version-aware physical restore

**Files:** `apps/api/src/local/backup-restore.ts`, bounded `backup-format.ts` historical descriptor compatibility if needed, `apps/api/test/backup-restore.test.ts` or focused historical test file.
**Interfaces:** existing restorePhysicalBackup(source,privateRoot,target,password,options), validateSnapshotFile schemaVersion and frozen migration checks. Manifest version travels with source bytes; public route/DTO/migration unchanged.

- [x] RED real encrypted historical archive fixtures (supported version26 and earliest version1): restore migrates only isolated destination, retains source bytes/identity/history and current source store, recovered authority inactive. Test old unknown/count/version/hash/schema tampering refuses before target publication. Run focused test command; expect historical valid archives fail on current restore path.
- [x] Pass declared historical schema to strict source validation, receive only historical table-count shape differences, migrate isolated staging then current validation/inactivation. Run `node --experimental-strip-types --test apps/api/test/backup-restore.test.ts apps/api/test/backup-validate.test.ts apps/api/test/backup-format.test.ts apps/api/test/upgrade.test.ts`; expected historical success plus hostile/current schema cases pass.
- [x] Record real results/limits and commit. Private upgrade-point restoration/retention is separate next work, not claimed fixed.

### Task 2: Retryable exact draft persistence

**Files:** `apps/web/src/drafts.js`, `apps/web/test/drafts.test.mjs`; existing app navigation/logout callers retain their safe flush gate.
**Interfaces:** existing createDrafts(persist,onError) get/set/flush/clearMemory. Track latest per-key write, retain failed snapshot for explicit flush retry, delete only successful current jobs; no hidden business API call.

- [x] RED tests transient failure then global flush succeeds with exact original value/key; persistent failure retains memory and rejects; failed old write superseded by newer successful write cannot poison global flush; late old success cannot clear pending newer write; null deletion retry remains exact. Run `node --test apps/web/test/drafts.test.mjs`; expect original poisoned-flush cases fail.
- [x] Implement smallest serial retry/state correction; meaningful await barriers, no sleeps/timing inference. Run drafts tests and existing web suite; expected all pass, no silent data loss on permanent failure.
- [x] Record source guidance, actual tests and commit.

### Task 3: Clean-source full build gate

**Files:** `package.json`, bounded reproducible development-only verification script/report under `experiments/dev-17/` if useful; no installer changes.
**Interfaces:** npm run check becomes typecheck→build→test→docs:check. Validate a clean tracked source snapshot without api/web dist and with locked dependency provisioning; original checkout artifacts untouched.

- [ ] Demonstrate original sequence cannot load desktop compiled dependencies in a clean source fixture, or record exact source proof plus actual fresh run failure. Do not delete/rename shared original dist or touch user artifacts.
- [ ] Correct check ordering, commit candidate, execute full check from owned fresh-source snapshot. Record precise revision/dependency method and result. Expected type/build/API/web/desktop/docs pass without inherited compiled output; no installed-product/clean-machine claim.
- [ ] Keep source changes scoped and provide reproducible command/log; commit evidence checkpoint.

### Task 4: Independent local acceptance and next handoff

**Files:** `experiments/dev-17/README.md` and bounded evidence, implementation archive `docs/implementation-records/2026-12-06-review-reliability-fixes.md`, relevant ticket/progress references, plan/ledger.
**Interfaces:** entire phase from825798d; source restore, exact pending draft identity and clean-build claims are reviewed together. No prior-phase re-review.

- [ ] Run final `npm run check`, 10Python contract tests and bounded fresh-source verification. One fresh read-only phase review using global constraints verbatim; collect all material/minor/declined findings.
- [ ] One RED→GREEN material fix pass if needed and green full gate; archive exhaustive rulings, test counts/commands, deferred minors and manual acceptance boundaries. No re-review.
- [ ] Commit accepted local fixes, remove only this phase workspace, preserve user audit. Continue upgrade-point management/recovery and remaining code work; provider/install verification stays user manual, no integration menu or bulk software-ticket closure.
