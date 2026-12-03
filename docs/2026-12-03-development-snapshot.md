# Development snapshot · 2026-12-03

The user explicitly requested organizing the current code, committing it and merging locally into main. This is a development integration checkpoint, not a production release or a claim that every ticket is done. No remote push or deployment is included.

## Implemented local scope

- Private Windows launcher and owner-paired loopback browser, SQLite WAL/foreign keys/checksummed migrations1–24, DPAPI-protected secrets and directory grants, durable native drafts.
- Projects/classification/nested task boards, current direct-scope order/search/tags, readiness, scoped Agent/session credentials, immutable context snapshots, versioned project tools, atomic execution and lifecycle/claim/epoch checks.
- Published Instructions/Specs and original-source history, References with immutable validated image attachments and explicit local-file observations, accepted completion/parent closure and separate review/integration/deployment provenance.
- Local activity/checkpoint refresh with bounded UI, embedded pinned Codex0.172.0 thread binding, real single-writer lease and MXC marker isolation, original approval/question protocol paths.
- Immutable owner decisions, durable outbox, known-unsent original-key retry, unknown-result read-only reconciliation, attempt fencing, separate recoverable window drafts.
- DEV29 local cross-tree attention, unique actual-task counts and ancestor carriers, direct mobile conversation routes, view-only single-state selection, older match-page retention and scope/scroll/native-draft return.

## Evidence and boundaries

DEV01–14/26/27 have local API/browser evidence under their `experiments/dev-*` folders. DEV24 actual unauthenticated native API/UI, single-writer and marker isolation are separate from synthetic request fixtures; see `experiments/dev-24/README.md`. DEV25 local final gate was174 API/31web/3desktop tests plus10 actual UI and3 controlled-provider UI cases; see its README. DEV29 last full test suite was181API/34web/3desktop and5 actual Edge390px cases; pre-merge verification is repeated on this snapshot.

The archived [phase ledgers](implementation-records/) record historical rulings and test commands. Their earlier no-commit constraints are superseded by this explicit user request. Review findings and final validation below are updated before merge.

## Open acceptance

- DEV21 independent clean Windows machine: user skipped, remains not_run, no release waiver.
- DEV24/25 dedicated device login was attempted, but the application still reported pending/auth_required at the last observation. Authenticated real-model start/steer, actual approval/input and native-crash reconciliation remain not_run. No desktop credentials are borrowed; a second writer was correctly denied.
- DEV29 missing-source direct-return and pending-original-command navigation browser scenarios remain to be demonstrated; final phase acceptance is not claimed merely by this integration.
- Project tool download/OAuth integration, retrospectives/knowledge implementation, complete i18n/a11y/background workflow, full export/backup/recovery, reference hardware, production installer and pilot/release gates remain open as their tickets specify.
- Current-host scale observations are not reference4vCPU/8GiB/SSD evidence. No real remote deployment or release validation is implied.

## Repository hygiene

Only product sources, tests, current specification/design documents, reproducible experiments and labelled synthetic evidence belong in the snapshot. Local browser/Codex homes, business databases/drafts, credentials, scratch logs, agent caches and unrelated generated design output stay local. The optional shutdown diagnostic imports its versioned support module rather than an ignored tmp file. CI targets Windows for the native tests; no remote CI result is asserted.

## Pre-merge validation

One independent read-only pre-merge review found2P1 and5P2 issues. A single fix pass added regression coverage and corrected:

1. Cross-ticket steer on a shared session: zero native frames for wrong task/epoch, original task remains steerable.
2. Fresh-checkout tmp assumptions: standalone experiments and direct API fixtures import one versioned scratch-parent initializer. The isolated staged checkout first reproduced ENOENT; its corrected full checks are recorded below.
3. Return links now use the current mobile column/filter state at activation.
4. Real context/connection anchors open and receive focus after navigation.
5. Draft/archived/hidden Specs do not contribute active Reference causes.
6. Authoritative scope loss clears obsolete actionable attention content.
7. Reference causes share signatures across descendants and are only materialized on the requested page, capped50 with an exact total; hidden causes still invalidate cursors.

The review did not assert live provider, clean-machine, remote CI or reference-hardware acceptance. No second review is substituted for regression tests. Final clean-snapshot and merged-tree validation results follow below.


Clean-snapshot validation additionally exposed CRLF bytes in the working source package: Git's required LF normalization changed the manifest's raw hashes after checkout. Source package text is normalized to the repository's existing LF policy and the manifest regenerated; the fresh-checkout check is rerun against actual staged bytes. This changes neither document wording nor pasted body literals.

Final staged-checkout verification on 2026-12-03 passed `npm run check`: 184 API, 35 web and 3 desktop tests, type checking, production builds and documentation validation (126 API operations). The checkout was materialized from Git's staged bytes without a pre-existing tmp directory; installed dependencies were reused through a node_modules junction. This is not a fresh dependency install or remote CI result. The latest actual-browser regressions additionally passed 5 DEV29 navigation cases, 3 review cases and 10 DEV25 cases. The merged main tree will receive the complete check again before reporting integration success.

## DEV-30 record-layer continuation

After the integration checkpoint, DEV29 added3 actual source/pending-command browser cases; its earlier local missing-source/native-pending navigation limitations are now superseded by `experiments/dev-29/evidence/processing-results.json`. Live-provider and real remote-device limits remain open. Full check remained184API/35web/3desktop PASS before beginning DEV30.

DEV30 record-layer development adds scoped unique retrospective originals, immutable revisions, explicit source-labelled user-instruction attestations, source/unknowns validation, root index and native-draft mobile editing. Candidate approval/implementation and ordinary action tickets are still subsequent DEV30 work. Current validation and remaining phase-review findings are recorded in experiments/dev-30/README.md; no full DEV30 acceptance is inferred from this subphase.
