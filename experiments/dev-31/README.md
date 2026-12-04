# DEV-31 persistent photographic backgrounds — local evidence

2026-12-04. Base `ff368cc`; continues `codex/dev29-direct-processing`. This gate covers the real local API, SQLite, native drafts and Edge workbench. It does not establish a release, a clean-machine installation, a live provider conversation or remote/cloud image processing.

The fixed five-photo catalogue reuses existing credited assets in `prototypes/collaboration-hifi/assets/backgrounds/SOURCES.md`: Tobias Keller (tekapo), sayid he (basong), Adriel Kloppenburg (valley), Corey Serravite (coast), KC Shum (abstract). No new download or live Unsplash search is performed. The production build copies these local assets; photographer/source attribution remains visible in the picker. Current neutral defaults remain unchanged; first photo selection defaults to 22%, bounded 0–65%.

## Verification

| Input / expected behavior | Observed | Evidence |
| --- | --- | --- |
| Fixed catalogue, exact credits, same-project local image; refuse path/URL/foreign asset/forged credits/invalid shade | pass; eight background API cases, including strict contract parity | `apps/api/test/backgrounds.test.ts` |
| Binary image corruption/type/byte/pixel/frame limits and replay | pass; eight existing attachment cases reused | `apps/api/test/attachments.test.ts` |
| Native modal preview, credited actual decoded photo, Cancel/Escape/focus return; no applied write | pass | scenario 1 in `evidence/ui-results.json` |
| Photo/shade Apply, native browser/service restart, original unshaded cover and rename preserving photo | pass | scenario 2 |
| Local preview Cancel creates no upload; Apply locally uploads validated original and isolates other project | pass | scenario 3, `local-photo-390.png` |
| Lost upload response, native restart, same-byte reselect, identical original key | pass | scenario 4 |
| Lost project response, reload, exact PATCH key/body with frozen choice | pass | scenario 5 |
| Concurrent project edit retains draft and requires explicit latest-version review | pass | scenario 6 |
| Corrupt image refused; modal bounded at 390px/1440px with reduced motion and no backdrop blur | pass | scenario 7, `picker-390.png`, `picker-desktop.png` |
| Delayed image decode cannot replace a later photo/reopened picker | pass | scenario 8 |
| Unsupported/over-10MiB file refused without attachment POST or outbound request | pass | scenario 9 |
| Unconfirmed original later definitively rejected as stale can enter explicit conflict review | pass | scenario 10 |
| Mountain/coast/rain/user images retain opaque task cards and visible keyboard focus | pass | scenario 11, `rain-task-focus-390.png` |
| Narrow 390px layout at CSS zoom 200% remains bounded | pass; this is a layout stress check, not an assistive-technology certification | scenario 11, `zoom-390.png` |
| Cosmetic changes preserve canonical task context/progress and no provider effect; SQLite reopen and migration checksums unchanged | pass | API cases; migrations 1–26 untouched |

Run from the repository root:

```
node --experimental-strip-types --test apps/api/test/backgrounds.test.ts apps/api/test/attachments.test.ts
node --test apps/web/test/backgrounds.test.mjs apps/desktop/test/drafts.test.mjs
npm run check
node experiments/dev-31/verify-ui.mjs
node experiments/dev-31/verify-review.mjs
```

The complete pre-review check passed 220 API / 43 web / 6 desktop tests, typecheck, production build and docs validation (137 operations). Tests run on owned temporary projects and native profiles, never the real user's projects or credentials. Windows link-isolation tests require permission to create their temporary links; a restricted run's EPERM is not an application pass. An initial test also exposed cwd-dependent scratch creation; it now uses an owned temporary directory independent of npm workspace cwd.

## Persistence and failure behavior

Backgrounds use the current project JSON/ETag/idempotency transaction and existing validated immutable attachments, with no migration or new dependency. Agents may read only their granted catalogue; owner project mutation protection remains. Only validated same-project asset IDs can be saved; local images use the existing protected `/api/v1/attachments/{id}` read route. Remote source URLs never become image/CSS URLs. The CSP adds only `blob:` to `img-src` for temporary preview. Binary bytes/base64 are never written into native drafts.

Apply persists the original operation before sending. Upload and project PATCH use separate original keys; an uploaded attachment is reused for PATCH recovery. Unknown uploads after restart require reselecting identical bytes; differing bytes cannot replace the original request. Before Apply, Cancel/Escape discards only preview. While busy, Escape preserves the modal and announces the running operation. After an unknown result, temporary close preserves the original and does not promise to undo an applied write. A definitive 412 to the original key is safe to review because the server checks durable idempotency receipts before project If-Match.

## Independent review and single fix pass

The one fresh reviewer of `ff368cc..744cb2c` identified 3 Critical and9 Important findings. All entered the single material fix pass, with observed RED→GREEN tests; no second review was requested. The initial local-photo test checked CSS/metadata rather than the rendered image, and its recovery case waited for a known network error. Those assertions did not prove real image load or abrupt-close recovery. The added `verify-review.mjs` now tests those exact gaps.

`evidence/review-results.json` records12 passing actual Edge cases: real local-image decode on all three surfaces after native restart; native ownership preventing another window replacing/deleting a committed original; abrupt page close followed by failed freshness check retaining the original key; Back invalidating the old picker; file replacement preparation and invalid replacement blocking Apply; Cancel immediately freezing inputs before delayed native deletion; locking clearing private photos; exactly one zero/65% shade layer; native radio focus and opaque metadata/page controls; both latest/draft shade in conflict review; animated WebP refused before preview/upload; and a definitively rejected first upload permitting a different selection while restored unknown originals stay protected. Existing11 UI cases also pass after the fixes. Animation remains supported for ordinary validated attachments but is refused for a workspace background.

Final complete check after the material fix pass:221 API /43 web /7 desktop tests, typecheck, production build and docs137operations passed (`tmp/dev31-review-final-check.log`). The twelve added review cases and eleven original scenarios passed separately. Test fixtures deliberately hold/abort responses and delay decode/native persistence; they do not simulate successful image rendering in place of actual decode. No second reviewer or re-review was used.

Native background slots are leased per browser page. New and recovered slots keep their exact original request; writes and deletion require that page's native lease. Unclaimed originals survive window close and can be explicitly selected when multiple saved slots exist. Potential dispatch is persisted before sending and every recovered pending operation is treated as potentially sent. Freshness failures cannot clear it. Only a response to a fresh first upload that definitively rejects validation can release that new attempt; the API records that the error came from the mutation response, distinguishing it from pre-write read failures.

Deferred Minor findings: an already-open home window refreshes covers on navigation/reload rather than automatically regaining visibility; the credited Unsplash source link opens a destination blocked by the desktop's local-origin navigation policy. Neither is counted as a passing cross-window live-cover or external-link acceptance case.

## Remaining separate gates

Independent clean Windows nondeveloper-machine acceptance remains user-skipped/not_run. Real provider authentication/send/steer/handback and distribution/upgrade/backup/recovery acceptance remain separate tickets. Full accessibility/assistive-technology and target reference-hardware performance are not established by these local checks. This file records local evidence; it does not waive those gates or mark the entire product complete.
