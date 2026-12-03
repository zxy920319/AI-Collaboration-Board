# Projects live UI implementation plan

> **For agentic workers:** Execute inline with executing-plans, TDD and final independent review. This continues the user's already-authorized DEV-01, preserving the approved design.

**Goal:** Connect Projects to the real SQLite service, provide a native safe pairing launch, and acquire browser/restart evidence before taking DEV-02.

**Spec:** DEV-01/22; DESIGN.md; 0.14 OpenAPI.

**Architecture:** Production HTML/modules in apps/web/src share the existing visual stylesheet and licensed assets, while the reference prototype stays independent. The local service serves a fixed asset manifest and API on one protected loopback origin. A desktop Node launcher starts the compiled service over private stdin and a separate modern-browser profile; its native request client performs bootstrap without exposing the pairing code to browser JS or URLs.

**Global constraints:** No demo data or simulated writes. Create stays on home; only clicking a project opens its empty three-column board. Keys immutable, ETag/idempotency maintained; failure retains input and uses the same operation key on unknown-result retry. User strings rendered as text. No localStorage secrets. Native pairing and static assets retain strict Host/Origin checks. Existing dirty files preserved. Clean-machine scenario remains user-skipped/not_run.

## Task 1: Serve production assets and native launch

Files: apps/api/src/local/web.ts; apps/api/test/web.test.ts; apps/api/src/server.ts; apps/web/scripts/build.mjs; apps/desktop/{package.json,launch.mjs,runtime.mjs}.

- [ ] RED: real asset requests use manifest allowlist, strict loopback Host/Origin, nosniff/CSP; unknown/traversal paths denied and SPA project deep links work.
- [ ] GREEN: serve built production assets with no secrets; bind assets and API to the same actual port.
- [ ] Implement native launcher with existing Edge/Chrome in independent private profile; context.request bootstrap shares HttpOnly session cookie, private stdin secret, pipe close ends service; no existing user profile access or external debug port.

## Task 2: Real project UI

Files: apps/web/src/{index.html,app.js,api.js,live.css}; apps/web/test/api.test.mjs.

- [ ] RED: API client binds Origin implicitly, same-origin cookies/CSRF, per-operation UUID, If-Match, explicit failure status and retry key persistence.
- [ ] GREEN: home loads actual projects, named native project form validates name/key/default type, success remains home, card click/URL opens empty board, settings rename/archive/restore and solid background use real PATCH.
- [ ] In-progress/errors cannot discard form values, permit duplicate submits or turn stale object versions into blind overwrites. Per-project local drafts persist separately in the private browser profile; actual project state comes only from server.
- [ ] Forms guidance: native form semantics, labels/constraints; disable only after valid submission; role=status/alert; no inline handlers or unsafe user HTML.

## Task 3: Browser and restart evidence

Files: experiments/dev-01/{verify-ui.mjs,evidence/*}; docs execution reports and ticket notes.

- [ ] Real browser test of initially empty home, create staying home, two independent projects, duplicate key/error retaining inputs, rename, archived list/restore, colors, refresh, two sessions/ETag conflict, narrow viewport/keyboard and script injection text.
- [ ] Restart actual service and browser on same isolated data root: projects and drafts retained, owner singleton; cookies secret never in URL. Screenshot actual UI.
- [ ] Run typecheck, API/client tests, build, docs check; independent security/correctness review, fix findings with regressions.
- [ ] Reconcile DEV-01 evidence against acceptance before proceeding to DEV-02. Do not equate core Projects evidence with later real-provider/whole-product release ATs.

## Review focus

- Auth/Origin enforcement applies equally to assets/deep links; static route never leaks arbitrary disk paths.
- Pairing stays native and browser profile is exclusive and independent of user's browser data.
- Unknown request result retains its exact payload/key, and explicit ETag conflict cannot overwrite newer edits.
- Project-specific form drafts and background do not leak across routes or survive logout into another owner.
- Rejected requests and malformed bodies keep user data and do not render untrusted HTML.

## Ledger

2026-12-01 Ruling: preserve prototype as reference; production source is separate. Retain its mono/periwinkle/porcelain visual system, not demo task logic.
2026-12-01 Ruling: use installed modern Edge/Chrome in a private application profile (Playwright Core transport), not the legacy WebBrowser control. This depends on a supported installed browser; no clean-machine compatibility claim.

2026-12-01: Production Projects implemented and 19 actual Edge scenarios pass. Durable drafts use owner-scoped native fsync+atomic-rename storage, not origin-bound localStorage. Browser sandbox, exact-origin network gate, child-lifetime checks and native challenge HMAC are verified. Final UI review findings fixed with regressions for acknowledged draft persistence, unknown retries, logout, actual restart, stale writes and renderer isolation. Later hierarchy and readiness extensions tracked in their own plans.
