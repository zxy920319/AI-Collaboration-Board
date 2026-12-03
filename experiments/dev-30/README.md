# DEV-30 linked retrospective record layer

Plan: `docs/superpowers/plans/2026-12-03-retrospective-records.md`; ADR0006/0007, FR070–077/096/101/102. This is the record-layer subphase, not full DEV30 acceptance.

Implemented: explicit task/subtree, classification board and root-board retrospective records; one open draft per exact scope; immutable revision history and creator/user-instruction provenance; owner/session labels; same-project/subtree source IDs and frozen source versions; reported unknowns; bounded body-free root index; short zero-output receipts; ETag/idempotency and project/session authorization; native exact draft/original request recovery; root index and direct original-work links. Migration25 is forward-only. No task/owner/occupation/context-signature mutation, model invocation or source-body fetch occurs.

External session writes require current project `read`/`plan:write` grants and an explicit user-instruction statement. That statement is the session's attestation, labelled session_reported, not independently verified owner authorization or an approval. Invalid bearer credentials never inherit owner-cookie rights. Candidates, owner classification/approval, ordinary improvement tickets, merge/retirement of guidance, and verified implementation in published originals remain the next DEV30 subphase. Historical reports are not current rules and are not injected into task context.

Verification on 2026-12-03:

- `node --experimental-strip-types --test apps/api/test/retrospectives.test.ts`:7 cases PASS after observed missing-route/migration RED; covers duplicate open scope, replay, unchanged task/context/provider, zero-output, immutable history, project/subtree validation, archive/stale versions, bounded scopes/principal cursors, session attestation/revoke and migration rollback preserving1–24.
- `node --test apps/web/test/retrospectives.test.mjs`:2 cases PASS after valid document receipt RED; malformed success remains unresolved.
- `node --test apps/desktop/test/drafts.test.mjs`:4 cases PASS including one new retrospective native-restart case after INVALID_DRAFT RED.
- `node experiments/dev-30/verify-records.mjs`:5 actual local Edge390px cases PASS in `evidence/records-results.json` and `records-mobile.png`: direct work-scope creation/unique root index, exact native draft plus service/browser restart, concurrent-save conflict/review, committed-save response loss followed by navigation and original-key retry, keyboard finalization/zero-output. Actual SQLite records remain unique, task state unchanged and provider effects zero.
- Whole-code gate passed191API/37web/4desktop tests, typecheck and production builds. Documentation route-table parity initially failed for two newly added GET routes; the missing prose rows are corrected and the complete gate will be rerun before accepting this subphase.

Form guidance used labelled native controls, server validation plus required/maxlength/reportValidity, explicit submit buttons, status/error announcements, 48px controls and visible focus after zero-output finalization. Exact text is set through DOM value/textContent; freeform reports never execute markup. No new dependency was added.

Independent review/fix pass and final complete gate results are recorded below when available. Live provider approval/handback execution, real remote mobile device, clean Windows machine and release readiness remain unverified separately.

## Independent review and correction

One independent read-only record-layer review found no Critical issues, one Important conflict-rebase issue and one Minor provenance-label issue. The Important issue was reproduced in the actual browser: another window's unknown-material warnings were absent from the conflict display. The single fix pass now displays title/body/unknowns/receipt/state, preserves the editor's actual changes, and adopts the latest values for fields unchanged locally. A real concurrent update verifies all three untouched fields survive the save. Creator provenance is explicitly labelled as the initiating source; individual revision authors remain in immutable history. Five actual browser cases passed again after this correction. No re-review is substituted for regression tests.

The strict runtime/OpenAPI parity test also passes, bringing the record-layer API cases to8. Final full verification after the review fix follows below.

Final record-layer gate after the review fix: `npm run check` PASS192API/37web/4desktop, typecheck, production build and docs128operations. Actual browser5 cases PASS after the concurrent-field fix. The phase is locally accepted as a record-layer deliverable; all candidate/approval/action/original-implementation gates remain open for the next subphase. No main merge or remote publication accompanies this development continuation.
