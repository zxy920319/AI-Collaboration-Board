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
