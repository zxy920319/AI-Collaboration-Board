# DEV-26 evidence

Run `node experiments/dev-26/verify-ui.mjs` after `npm run build`, with native Windows/browser access. Results: [UI scenarios](evidence/ui-results.json). Seven real browser scenarios include controlled-file checksum report, explicit provenance, two-client revoke conflict, durable draft and service/browser restart, revision invalidation, unsupported sync and 390px layout.

`apps/api/test/tools.test.ts` covers two-project pins, immutable revisions/reports, version/hash/auth/optional/applicable readiness, session impersonation rejection, credential-bearing sources, mutable version rejection, old grants and current revision, revoke, and a real HTTP tripwire proving zero downloads. `apps/web/test/tools.test.mjs` rejects mixed-revision view construction. `npm run check` verifies migrations, types, test suites, build and contract docs.

Native package installation, native adapter probing and MCP OAuth success: **not_run**, no connected synchronizer. Reports remain explicitly owner_confirmed/session_reported. No manifest source is fetched by this implementation; capability gaps are durable results. DEV-08 may consume current computed readiness while retaining this provenance, not assume a native machine probe occurred.
