# DEV28 bilingual interface and accessibility

Task1 foundation only; full UI/keyboard/assistive technology acceptance is not claimed.

Implemented the already-canonical strict PATCH `/local/preferences` owner/CSRF/If-Match/idempotency route, sharing the GET LocalApp projection/etag. Unknown fields/locales, missing preconditions, stale versions, changed original-key input, foreign agent credentials and late revocation refuse; replay retains the original response. Authored source revision bytes remain unchanged. No new schema migration or new API operation was added.

Explicit dictionaries interpolate original values once without translation/normalization/HTML escaping; renderer remains responsible for contextual escaping. Date/number formatting uses the chosen locale through Intl. Preference controller flushes existing drafts before its own command, keeps the exact request/key during unknown-result retry, and reads current committed state after a historical receipt so another window's newer preference is not overwritten. It receives no provider/business operation to dispatch.

Actual owned native-process evidence: new workspace defaults to Chinese; explicitly saved English survives native rebootstrap/process restart, browser reload and physical recovery/opening the independent copy. Server privately reports stored locale to its matching native launcher; existing databases never receive a new-workspace default. UI labels are not fully localized yet.

Focused evidence: tmp/dev28-local-preferences-red.log → dev28-local-preferences-green.log (2APIcases), tmp/dev28-locale-foundation-red.log / dev28-preference-client-red.log / dev28-locale-controller-red.log → dev28-locale-controller-green.log (5webcases), tmp/dev28-preference-native-restart-red.log → dev28-preference-restored-restart-green.log (4actualprocesscases). `evidence/locale-restart-results.json` records actual owned-process results. No real provider/model/profile/account/user data is used.

Next: UI language selector/all navigation/forms/errors/status/first-use/recovery; complete static key coverage; keyboard/focus/field associations;390px/desktop200%zoom,44px targets/long text/photo/font/reduced motion; one fresh whole-phase reviewer and one material fix pass. Complete AT075/076 remains open.

Task1 complete regression325API/50web/14desktop/type/build/docs137operations PASS (`tmp/dev28-task1-full-check.log`). Four actual native restart/recovery preference cases pass; this accepts the foundation for Task2, not complete bilingual UI/AT075/076.

## Task2 home/project checkpoint (broader Task2 remains open)

Visible language controls appear in page and modal chrome. Home/project navigation, cards, create/settings form, conflict/unknown-result/error text and connection status use explicit bilingual keys. Input values and original requests are never catalog lookups. A read-only locale refresh adopts another window committed preference after flushing local draft persistence. Unknown preference commands and business commands are never retried by polling.

Five actual390px desktop cases PASS (`tmp/dev28-project-surfaces-final-ui.log`, `evidence/ui-results.json`): visible persisted selector; mixed-language original unsaved form values across both directions; original cover/photographer retained; another window language change preserves the current form; unknown creation keeps its exact body/key and only one POST across switches. The home-cover rewrite mistake and missing English error feedback were reproduced and fixed before acceptance (`tmp/dev28-home-cover-regression-red.log`, `tmp/dev28-project-error-language-red.log`). Screenshot: `evidence/project-unknown-english-mobile.png`.

Checkpoint full325API/50web/14desktop/type/build/docs137operations PASS (`tmp/dev28-project-surfaces-checkpoint.log`). At that checkpoint, board/context/identity/tools/references/background dialog and later business surfaces remained unlocalized; this is not full bilingual or accessibility acceptance.


## Task2 project/business surfaces (2026-12-06)

Board/classification/task forms, definition/state controls, context snapshots, identity/credential controls, tool requirements/readiness, references, background picker, attention and activity use explicit bilingual interface keys. Original descriptions, published Instructions/Specs, provenance, provider/authored summaries, IDs, revisions, hashes, credential output and exact pending request bodies/keys are retained. Only fixed system attention reasons translate by known code. The built-in photo/color labels translate by asset ID; photographer names and source URLs remain original.

Six additional actual390px owned-workbench cases PASS (`tmp/dev28-business-final-ui.log`, `evidence/business-ui-results.json`, reproducible with `node experiments/dev-28/verify-business-ui.mjs`): long mixed-language task/classification drafts; unknown task creation preserves exact request and one POST; published context sources and snapshot identity; identity/tool drafts and local tool save; background controls/original attribution/selected file; reference metadata/selected file with no POST. Existing five home/project cases also PASS (`tmp/dev28-business-home-regression-ui.log`). Screenshots: `task-unknown-english-mobile.png`, `references-english-mobile.png`.

Actual checks caught and fixed background editing being invalidated by locale-triggered board reload (`tmp/dev28-business-first-ui.log`), and the reference local repaint dropping mounted activity/sync controls (`tmp/dev28-reference-mounted-chrome-red.log`). Locale-triggered loads preserve an open background editor; reference repaint retains its original state and native file input, then remounts shared project chrome. Ordinary navigation still invalidates background editing. This accepts the Task2 language/data-preservation scope, not full accessibility or remaining business-page coverage.

Full regression325API/77web/14desktop/type/build/docs137ops passed before the final two DOM fixes (`tmp/dev28-business-surfaces-full-check.log`); final checks follow in the ledger. Approval service quota had temporarily prevented actual checks; normal approval resumed after its stated reset time, and all actual checks above then ran through the normal approval path. No restriction was bypassed.

Final Task2 full325API/77web/14desktop/type/build/docs137opsPASS (`tmp/dev28-task2-final-full-check.log`). Final existing5home/project actualPASS (`tmp/dev28-task2-final-home-ui.log`), plus6business actualPASS (`tmp/dev28-business-final-ui.log`). DEV28 remains in progress: Tasks3–6 and AT075/076 are open.


## Task3 partial documents/retrospectives/candidates (2026-12-06)

Instructions/Spec editing and publication, immutable import and revision pages, shared navigation/public AI connection guidance, scoped retrospectives and candidate proposal/review/proof surfaces now use explicit bilingual interface copy. Published bodies, author IDs, source hashes and historical proof remain original; historical implementation and repository self-report labels retain their qualifications.

New import source language is explicitly stored (default und), independent of UI locale. Unchanged textarea representation retains original CRLF bytes; an actual edit retains entered bytes. The same source-preserving field capture is used for Spec, retrospective and candidate forms. Existing pending commands always bypass recapture. Import preview reuses its already calculated original hashes when UI language changes.

Nine actual owned-window cases PASS (`tmp/dev28-documents-candidates-ui-green.log`, `evidence/document-ui-results.json`, reproducible `node experiments/dev-28/verify-document-ui.mjs`): independent source metadata/original preview; existing Spec CRLF/title-only save; unknown import exact operation and one POST; immutable import/revision and English public guidance; explicit retrospective save/record; retrospective CRLF/title-only save; unknown retrospective operation/status; candidate replacement CRLF preservation; unknown proposal exact operation/source revision/proposal key plus review draft retention with zero automatic approvals. This brings incremental UI observations to20 including the earlier11; it is not full bilingual/accessibility acceptance.

Observed failures were fixed rather than waived: preview disappeared on repaint (`tmp/dev28-document-first-ui.log`); unknown retrospective status disappeared on repaint (`tmp/dev28-retrospective-first-ui.log`); browser normalization changed untouched candidate CRLF bytes (`tmp/dev28-candidate-first-ui.log`). API fixtures were corrected to strict Spec import requirements without changing schemas. No real provider/model/profile/account/user data is used. Execution/acceptance/delivery, conversations/recovery, accessibility and final independent phase review remain open; Task3 is not complete.

Task3 partial checkpoint full325API/90web/14desktop/type/build/docs137opsPASS (`tmp/dev28-task3-partial-full-check.log`). The nine actual UI cases above pass; no Task3 completion or full phase acceptance is claimed.


## Task3 execution, acceptance and delivery (2026-12-06)

Execution ownership/context checks, progress/block/resume/stop/handoff, completion/parent closure/owner merge declaration and review/delivery sources use explicit bilingual interface copy and stable refresh markers. Original workspace reports, dependency evidence, result bodies, criterion IDs, acceptance evidence, historical sources and pending command bodies/keys remain original. Self-reported deployment is not promoted to confirmed deployment; closure history retains valid/invalid status. A closure with gaps keeps confirmation disabled.

Shared form capture explicitly records unchecked named checkboxes before preserving unchanged source fields. Repository/merge confirmations retain saved checks on repaint. External-stop and reopen confirmations use named UI-only draft values; protocol request construction does not include them. Target changes/rebase still clear target-specific confirmations.

Six additional actual owned-window cases PASS (`tmp/dev28-execution-first-ui.log`, `evidence/execution-ui-results.json`, reproducible `node experiments/dev-28/verify-execution-ui.mjs`): explicit claim/start with original checks and runtime unknown; unknown progress exact request/one POST; blocker/resume/handoff source fields and checked/unchecked choices; unknown completion exact request/criteria/body/one POST; reported deployment remains reported while owner review is explicit and reopen draft does not execute; parent closure retains acceptance and creates no parent execution. These are local business-state fixtures, not real provider or repository validation.

All earlier20actualcases also pass on the final Task3 code (`tmp/dev28-task3-home-ui.log`, `tmp/dev28-task3-business-ui.log`, `tmp/dev28-task3-documents-ui.log`). Parallel load exposed a verifier race reading a draft when the retry button was visible but still disabled during persistence; the retrospective/candidate verifiers now wait for the request to settle and the button to enable. The same parallel run then passed. Incremental UI coverage is26; accessibility, conversation/recovery/native guidance and the final independent phase review remain open.

Final Task3 full325API/103web/14desktop/type/build/docs137opsPASS (`tmp/dev28-task3-final-full-check.log`). Twenty earlier UI cases and six execution/acceptance/delivery cases pass on the final code. Task3 implementation is complete; DEV28 Tasks4–6 and AT075/076 remain open.


## Task4 partial backup/recovery (2026-12-06)

Physical backup and logical export/preflight/apply/reconciliation use explicit bilingual interface copy. Password DOM nodes remain ephemeral; passwords never enter templates, status records, native draft storage or browser storage. Backup result rows retain their native action state; readonly original draft JSON is unchanged across switches. An unresolved native result list remains unknown until its actual response. Logical recovery retains the same native file input, File object, saved descriptor/hash/operation key and native draft ownership. UI initialization remains locked until the native claim returns. Only the two fixed warnings generated by imports.ts translate through an explicit allowlist; unknown warning text is preserved verbatim.

Seven actual owned-store/window cases PASS (`tmp/dev28-recovery-ui-green.log`, `evidence/recovery-ui-results.json`, reproducible `node experiments/dev-28/verify-recovery-ui.mjs`): deferred native list and ephemeral passwords; cancellation; actual encrypted backup; wrong-passphrase feedback in both locales with no copy; readonly retained drafts and explicit inactive-copy open; actual native JSON export and blocked nonempty-target preflight preserving original selection; unknown logical Apply keeping original bytes/key with one POST across switches, then explicit same-key reconciliation.

The actual logical test exposed a cross-feature bug: a language preference receipt incorrectly consumed empty-target eligibility. API RED `tmp/dev28-locale-recovery-gate-red.log` -> GREEN `tmp/dev28-locale-recovery-gate-green.log` permits only the current workspace/current owner exact PATCH:/api/v1/local/preferences receipt scope. Other routes, owner identities and lookalike suffixes still block recovery, as do business objects and effective grants. No import schema or authority is restored. The verifier now uses the application's native JSON export rather than the wrapped HTTP response envelope, waits for recovered UI initialization, and awaits recovered fixture processes before deleting owned scratch directories.

This brings incremental UI observations to33. Task4 remains open for conversations, decisions, provider requests and native guidance; Tasks5–6/AT075/076 remain open. Real provider, clean-machine, manual OS picker and production release gates are not accepted here.

Task4 backup/recovery partial checkpoint full326API/109web/14desktop/type/build/docs137opsPASS (`tmp/dev28-task4-recovery-full-check.log`). Seven actual recovery cases pass. Conversations/decisions/approvals/native guidance and the remaining phase gates are still open.


## Task4 decisions and controlled conversation projection

Decision forms, saved versions, reliable handback, original-context review, native draft recovery and qualified delivery labels now use explicit interface keys. Original decision text remains textContent. An unchanged textarea retains original CRLF bytes at explicit save. Unknown original requests remain locked and show an explicit check notice on language-triggered reload; activation never dispatches them.

Four additional actual owned production UI/API/SQLite/native-draft cases PASS (`tmp/dev28-decision-ui-green.log`, `evidence/decision-ui-results.json`, reproducible `node experiments/dev-28/verify-decision-ui.mjs`): unchanged source CRLF through language switches and save-only; committed-save response loss with exact original operation and one POST across switches; actual browser/service restart retaining English and the original pending operation until explicit same-key reconciliation; original saved text/undelivered qualifications in both locales with zero native sends. This brings incremental actual owned application observations to37.

Separately, five controlled browser projection cases PASS (`tmp/dev28-conversation-projection-ui-green.log`, `evidence/conversation-projection-ui-results.json`, reproducible `node experiments/dev-28/verify-conversation-projection-ui.mjs`). They cover original AI message/operation/question/options/unsent answer, unknown answer exact-key/body/etag reply without ordinary-message fallback, ended-answer retention, retained wait mode while running, and unchanged composer CRLF/original unknown send through language repaint and explicit retry. The transport and draft store are in-memory fixtures. These five are not counted as production API/native persistence or authenticated provider acceptance. The initial RED caught lost wait selection and CRLF normalization; both were fixed.

Native startup errors use an explicit bilingual known-reason/fallback module when persisted language may be unavailable, without echoing paths. The actual launcher pre-storage failure and pure known-reason/fallback checks pass (`tmp/dev28-native-launch-guidance.log`). Native picker labels and pre-script opening/noscript help show both languages. File extensions, paths, grants and picker behavior are unchanged. Manual OS picker/installer, real provider and accessibility acceptance remain separate; initial static chrome is still replaced by authoritative stored-locale UI after initialization.

Task4 final full326API/115web/16desktop/type/build/docs137opsPASS (`tmp/dev28-task4-final-full-check.log`). Final-built actual4decision and7recovery plus controlled5conversation PASS (`tmp/dev28-task4-final-{decision,recovery,conversation}-ui.log`). Native startup2tests pass. Task4 checks marked; ready for commit/task-done, then keyboard/focus/layout Task5. No whole-phase acceptance, final reviewer or real provider/install/manual screen-reader claim.
