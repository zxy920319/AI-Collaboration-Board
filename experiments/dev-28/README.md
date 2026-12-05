# DEV28 bilingual interface and accessibility

Task1 foundation only; full UI/keyboard/assistive technology acceptance is not claimed.

Implemented the already-canonical strict PATCH `/local/preferences` owner/CSRF/If-Match/idempotency route, sharing the GET LocalApp projection/etag. Unknown fields/locales, missing preconditions, stale versions, changed original-key input, foreign agent credentials and late revocation refuse; replay retains the original response. Authored source revision bytes remain unchanged. No new schema migration or new API operation was added.

Explicit dictionaries interpolate original values once without translation/normalization/HTML escaping; renderer remains responsible for contextual escaping. Date/number formatting uses the chosen locale through Intl. Preference controller flushes existing drafts before its own command, keeps the exact request/key during unknown-result retry, and reads current committed state after a historical receipt so another window's newer preference is not overwritten. It receives no provider/business operation to dispatch.

Actual owned native-process evidence: new workspace defaults to Chinese; explicitly saved English survives native rebootstrap/process restart, browser reload and physical recovery/opening the independent copy. Server privately reports stored locale to its matching native launcher; existing databases never receive a new-workspace default. UI labels are not fully localized yet.

Focused evidence: tmp/dev28-local-preferences-red.log → dev28-local-preferences-green.log (2APIcases), tmp/dev28-locale-foundation-red.log / dev28-preference-client-red.log / dev28-locale-controller-red.log → dev28-locale-controller-green.log (5webcases), tmp/dev28-preference-native-restart-red.log → dev28-preference-restored-restart-green.log (4actualprocesscases). `evidence/locale-restart-results.json` records actual owned-process results. No real provider/model/profile/account/user data is used.

Next: UI language selector/all navigation/forms/errors/status/first-use/recovery; complete static key coverage; keyboard/focus/field associations;390px/desktop200%zoom,44px targets/long text/photo/font/reduced motion; one fresh whole-phase reviewer and one material fix pass. Complete AT075/076 remains open.

Task1 complete regression325API/50web/14desktop/type/build/docs137operations PASS (`tmp/dev28-task1-full-check.log`). Four actual native restart/recovery preference cases pass; this accepts the foundation for Task2, not complete bilingual UI/AT075/076.
