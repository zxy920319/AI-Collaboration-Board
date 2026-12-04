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

## Candidate approval and confirmed-improvement closure (development phase)

Implemented: source-linked proposals with concrete future use/applicability/evidence/assumptions, logical proposal-key and exact active-duplicate protection, immutable source revision/hash, owner-only classification/rejection, approved-pending separation, exact newer current published-original proof, same-original revision/merge/simplification/retirement with old-content removal, ordinary confirmed improvement Ticket creation using the shared hierarchy creator, late-failure rollback and logical action dedup, exact current accepted completion/closure proof, immutable histories and source reads. Action links are separate from closed report originals and change the current projection ETag without rewriting report history. Migration26 appends tables/audit while preserving1–25.

The owner-facing project page separates experience/candidates from References and current Instructions. Native exact draft/pending recovery, bounded indexes/replacement/Spec pickers, explicit read/reload after cursor expiry, preserved selected targets after restart and explicit general/code task choice are included. Rule proposals cannot use ordinary Spec approval to bypass the owner-published Instructions authority. Candidate implementation is a historical receipt tied to an original revision or accepted work result; it is not proof of effectiveness or continuing equality with later versions. Different-original merges are refused rather than partially applied.

Repository original changes remain owner_reported and pending_external_verification, with commit/path/evidence; no native git verification, remote integration or deployment is claimed. Native provider/clean-machine/real remote-device/reference-hardware gates remain separate. No model or source-file body is fetched by this phase.

Evidence before the independent phase review:

- Candidate API10 cases PASS, confirmed-action API6 cases PASS. Source identity/dedup/grants, pending approval, current publication/archived Spec/foreign target checks, actual source retirement, repository-report limits, exact accepted artifacts and migration rollback are covered. Focused hierarchy/execution/record/action regression26 PASS; combined record/candidate/action24 PASS.
- Added2 web candidate-receipt tests and1 native-draft test after observed RED. Malformed receipts stay unresolved, long exact proposal/confirmation drafts survive native restart.
- `node experiments/dev-30/verify-candidates.mjs`:6 actual local Edge390px cases PASS in `evidence/candidates-results.json`: exact draft/service restart, immutable historical source read, pending approval/new published Instruction/context signature, response-loss/original-key single ordinary action, keyboard accepted-action verification, published removal/atomic retirement/current index/history. Zero provider effects; the only execution is an explicitly controlled ordinary owner logical test execution.
- `node experiments/dev-30/verify-pickers.mjs`:3 actual local Edge390px cases PASS in `evidence/picker-results.json`:35+ proposals across bounded pages and expired-cursor recovery while editing;105 Spec originals and preserved later-page target across service/browser restart; explicit code improvement remains a code backlog ticket. Initial picker/cursor/type failures were observed and corrected.
- Current contract has136 API operations, including exact source-revision and current accepted-action-result reads. Runtime schema parity tests cover both added modules. The whole code gate and existing record browser regression are repeated before acceptance.

One fresh independent review and its single material fix pass are still pending for this candidate/action phase. The preceding record-layer review is not reused as a candidate-phase sign-off.

Candidate-phase pre-review whole gate: `npm run check` PASS208API/39web/5desktop, typecheck, production build and docs136operations. Final actual browser regressions PASS6 candidate closure +3 bounded picker/type +5 preceding record cases. New whole-phase review is next; no review result or full DEV30/release acceptance is inferred yet.

## Candidate-phase independent review correction, 2026-12-04

The one independent review of a0479b2..f898d0b completed after an interrupted original turn; no subsequent fixes were re-reviewed. It found0Critical,7Important and2Minor issues. The single correction pass reproduced and fixed all findings:

1. Require both current read and plan:write for scoped history writes/candidate proposals, even with known IDs and owner cookies.
2. Reject a changed logical action_key after linkage, rather than acknowledging an unreserved alias; new HTTP-key retries retain the original logical key.
3. Logical replay and explicit rejection remain possible after predecessor versions change; approval/application still check exact prior versions.
4. Receipt validation checks the submitted decision/proof; a returned task must match the candidate's actual link before the original pending command clears.
5. New-scope action confirmations bind parent/version/node and require fresh confirmation after a scope change. Existing pending operations retain their original bytes.
6. Unsupported repository replacements fail during review rather than becoming impossible approved work.
7. Candidate detail/history display exact publication revision/excerpt/receipt, repository report or accepted-result identity and source links.
8. The retrospective entry scopes its linked candidate list; project-wide replacement selection remains separately bounded.
9. Retired predecessors preserve their historical implementation receipt; optional superseded_by links to the replacing proof, retaining4000-character receipts without an over-limit prefix.

Observed RED logs are local scratch dev30-review-boundaries-red, review-replacement-red, review-receipt-limit-red, review-client-receipt-red and review-ui-red. GREEN proof includes all212API/41web/5desktop tests, typecheck, production build and docs136operations (`npm run check`), plus4 actual browser review regressions in `evidence/review-results.json`. Final actual browser regressions on2026-12-04 also passed6 candidate-closure,3 picker/type and5 record cases. Total actual browser checks in this local phase:18. Evidence timestamps describe actual local runs; no live provider, remote device, reference hardware or external repository verification is inferred.

The local candidate/action phase is accepted after this single fix pass. Full release and the independently listed provider/clean-machine/external-original gates remain open. No automatic main merge or remote push is part of this continuation.
