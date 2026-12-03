# DEV-24 Embedded Codex: local native evidence

Fixed provider: Codex CLI0.172.0. Use the private native launcher and dedicated app-owned CODEX_HOME; never borrow desktop authentication. `docs/superpowers/plans/2026-12-02-embedded-codex.md` contains the implementation plan.

## Reproduction

Build first with `npm run build`. On Windows x64 with Edge/Chrome:

- `node experiments/dev-24/verify-mxc.mjs`: actual MXC marker isolation controls, outside/junction and protected-child denial.
- `node experiments/dev-24/verify-scope-gate.mjs`: native broker directory proof and actual exclusive home lease.
- `node experiments/dev-24/verify-api.mjs`: actual unauthenticated managed thread, one registry row on replay, second OS writer refusal, restart without provider auto-resume.
- `node experiments/dev-24/verify-ui.mjs`: actual owner browser, disabled unauthenticated send, exact native drafts/IME/clipboard/restart/390px.
- `node experiments/dev-24/verify-reply-ui.mjs`: explicitly synthetic provider-question UI fixture; original key/body/ETag retained. Not live provider acceptance.
- `node experiments/dev-24/verify-shutdown.mjs`: optional owned-process shutdown diagnostic. Its support import is versioned here and logs handle types, not credentials.

Current evidence: `evidence/mxc-results.json`, `scope-policy-results.json`, `api-results.json`, `ui-results.json`, `reply-ui-results.json`. Historical failed isolation attempts remain labelled in their original files; legacy permissions are never a runtime fallback.

## Remaining gates

Dedicated product device login was attempted, but no provider authentication-success receipt was observed. Live authenticated start/steer, actual approval/input and provider-crash reconciliation remain not_run. A second connection was correctly denied by the single-writer lease; do not terminate or take over a user's Codex process. Interactive native picker selection is not covered by the fixture grants used in these probes. DEV21 clean-machine testing was user-skipped and remains not_run.

`open-workbench.mjs` opens only an app-owned interactive test project and never automatically logs in, resumes an old thread, or sends a model prompt. Authentication must be completed manually. Windows Computer Use stopped when it could not verify the current browser URL; no authentication UI automation or credential copying was performed.
