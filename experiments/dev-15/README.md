# DEV-15 logical export and isolated recovery — in progress

2026-12-04. Contract checkpoint `3e7d1e8`, following DEV31 local acceptance `a4a7865`. Backend preview and inactive transactional recovery are implemented and verified below. Native file review, response-loss/restart recovery UI and the whole-phase review remain pending; DEV15 is not complete.

## Task2 read export evidence

`apps/api/test/exports.test.ts` currently exercises7 API/SQLite scenarios in owned temporary memory stores:

- Complete54collection count/hash manifest; exact parent/child/action/source/candidate/revision/decision/context/image bytes and no token, verifier or directory root.
- Single-project complete graph and explicit Markdown download without another project's objects.
- Owner-only reads even with owner cookie plus agent bearer; corrupt original image refuses without partial data.
- Real local API start/progress/complete, owner review and explicit parent closure, immutable source hashes/acks, original result pointers and tool report/authorization history. Tool reports are observations, not proof of actual tool installation.
- Authenticated unchanged export ETag and10MiB refusal with source objects intact.
- Owned protocol-projection fixture for session-scoped messages/events/questions/turns/history/bindings and original binding/resume/send/reply effects. Every connection/attempt/cursor/native receipt sentinel stays excluded, unknown input/key is preserved, and export changes no original effect. This is a controlled protocol data fixture, not a real provider conversation or authentication pass.
- Hostile Markdown source/title remains literal; large numbers of backtick runs stay bounded without a call-stack overflow. Markdown includes all non-binary originals/history, with image metadata rather than base64 bytes. JSON is the restorable artifact.

`apps/api/test/export-contract.test.ts` checks every actual SQLite table/column inclusion/exclusion, exact payload/manifest coverage, strict source schemas, reference-graph compilation, original payload immutability and explicit restoration pointers/counters/change notes. `apps/api/scripts/sync-export-schema.mjs --check` verifies the packaged static schema graph against the canonical contract; the service never reads the Docs tree to answer an export.

Task2 complete check passed232 API /43 web /7 desktop tests, typecheck, production build and docs137operations (`tmp/dev15-task2-full-check.log`). Seven read-export scenarios and four strict contract/coverage tests passed. This establishes read export only; it is not a successful import/recovery or native UI gate.

Run from the root:

```
node --experimental-strip-types --test apps/api/test/export-contract.test.ts apps/api/test/exports.test.ts
node apps/api/scripts/sync-export-schema.mjs --check
npm run typecheck
npm run docs:build
npm run docs:check
```

## Task3 backend recovery evidence

Forward migration27 preserves all26 preceding checksums and existing work, with failed-upgrade rollback. Historical principals/workspaces and typed read-only effects, authorization and replay metadata have separate immutable storage; operational provider effects and old replay receipts remain empty. Activity writers pause only during synchronous restoration on one connection and reset even on failure.

Thirteen API/SQLite recovery cases now pass, covering pure preflight, fresh-manifest source/graph/image corruption, scopes/cycles/version/size/unique sequence/boundary checks, owner authority, original-hash Apply, initialized owner preservation, original-key replay and concurrency, nonempty refusal and halfway rollback. Full completed/native fixtures recover and re-export into a second empty workspace;40 unchanged source collections are compared by exact content hashes. Original candidate creation input/fingerprint semantics are verified against actual source storage. Historical delivery reads remain available and reconciliation explicitly refuses without contacting a provider.

Active executions stop; related tickets become blocked before start, unfinished assignments are cleared and epochs advance. Pending native questions expire. After explicit owner unblock/reassignment, the original context is stale and only a new context permits a fresh execution. Closing and reopening an owned file database preserves this inactive state and passes integrity/foreign-key checks. Report facts are typed in identity history, with original package hash and source/target workspaces. Logical packages reserve1KiB under the10MiB request limit so the identical file fits its Apply envelope.

Final backend check:248 API /43 web /7 desktop tests, typecheck, production build and docs137operations PASS (`tmp/dev15-task3-final-check.log`). The added exact-collection and fresh-start assertions also pass (`tmp/dev15-exact-collections.log`, `tmp/dev15-deliberate-restart.log`). See `evidence/backend-recovery-results.json`.

No provider, external URL, authorized local source file or actual user workspace is accessed by these tests. Protocol/native data are explicitly controlled fixtures, not a real provider acceptance. Physical WAL backup, distribution upgrade/rollback, clean Windows installation and real provider continuity remain separate gates. The package hashes are integrity checks, not signatures. Native file/preview/Apply UI and exact-file response-loss/restart handling remain Task4, not_run.

## Task4 native export and recovery UI (review pending)

The home and project screens now open an explicit export/recovery dialog. Windows exports use an owner-checked native save location, not disposable browser downloads. Workspace/project JSON and project Markdown are separate actions. File recovery first preflights a bounded user-selected JSON package and displays count, integrity and inactive-restoration warnings. Prepared work can be cancelled; an uncertain Apply retains its original key and both exact byte/canonical hashes. Reopening or restarting requires reselecting identical bytes before any explicit retry; no automatic recovery/model action runs. Native drafts accept only a strict bounded descriptor, preview and report, never a package body or image bytes. Page claims reject another window's replacement/deletion of a staged original.

Eight actual owned desktop/browser cases PASS in `evidence/ui-results.json`, including persisted export bytes and cancelled chooser, source/project isolation/Markdown, invalid file, pure preview/no writes, prepared Cancel, delayed preview close, native reload/reselection, mobile width, committed-response loss, native process restart, substituted file refusal, exact original-key replay/report, restored original image decode/inactive session and nonempty target refusal. The save chooser is injected to an owned temporary test path; manual Windows SaveFileDialog interaction is explicitly not_run. Screenshots: `evidence/recovery-preview-mobile.png`, `evidence/recovery-applied-mobile.png`.

Current complete check:248 API /45 web /9 desktop tests, typecheck/build/docs137operations PASS (`tmp/dev15-ui-full-check.log`). Whole-phase independent review and its one material fix pass are still pending. DEV15 is not yet a completed acceptance gate. Real provider/clean Windows/physical backup/distribution gates remain separate.

## Final independent review and one material fix pass

2026-12-05: the same interrupted reviewer resumed and completed `a4a7865..deab208`, finding1Critical+9Important, no Minor findings. All10 are fixed in one RED→GREEN pass; no re-review. See `evidence/review-findings.json` for each reproducer and result.

Source confirmations/execution/completion/closure histories and historical deliveries retain authoritative insertion order, including equal timestamps; attention and detail share the same latest delivery observation. Selected-project exports reject unrelated shared-agent session audits. Native approval command text is stored separately from provider cwd; export excludes generated directory metadata and keeps user-authored text. Ambiguous pre-change approval displays refuse with `EXPORT_SOURCE_REVIEW_REQUIRED` rather than guessing or rewriting originals. The specific receipt turn correlation is retained without its native receipt.

Preflight now checks complete Spec/Instruction/tool revision series, imported-source summaries, current and past retrospective/candidate sources/authorship/authorization, exact derived projections, missing/mismatched send/reply deliveries and remaining physical uniqueness keys. Historical mutable versions may be older than today's objects; today's subtree is not imposed on historical sources. Accepted provider-reply transport with an unknown delivery remains a valid inactive observation.

Native recovery prioritizes unresolved Apply, exposes labeled saved records with explicit selection and native page ownership, and allows dismissal after the original-key server receipt lookup definitively returns `IMPORT_NOT_EMPTY`. Nine actual desktop scenarios pass, including multiple drafts across a native restart and390px layout. Screenshot `evidence/recovery-multiple-mobile.png` was inspected.

Final complete gate:285API/45web/10desktop/typecheck/build/docs137operations PASS (`tmp/dev15-review-final-check.log`), nine actual desktop cases PASS (`tmp/dev15-review-final-ui.log`). All use owned temporary stores/profiles. DEV15 local logical-recovery artifacts are accepted for DEV16 consumption; AT078's distribution-upgrade portion remains not_run until DEV16/release work. This does not close real provider, manual SaveFileDialog, clean Windows or release acceptance.
