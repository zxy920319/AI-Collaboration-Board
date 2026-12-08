# DEV-26 evidence

Run `node experiments/dev-26/verify-ui.mjs` after `npm run build`, with native Windows/browser access. Results: [UI scenarios](evidence/ui-results.json). Seven real browser scenarios include controlled-file checksum report, explicit provenance, two-client revoke conflict, durable draft and service/browser restart, revision invalidation, unsupported sync and 390px layout.

`apps/api/test/tools.test.ts` covers two-project pins, immutable revisions/reports, version/hash/auth/optional/applicable readiness, session impersonation rejection, credential-bearing sources, mutable version rejection, old grants and current revision, revoke, and a real HTTP tripwire proving zero downloads. `apps/web/test/tools.test.mjs` rejects mixed-revision view construction. `npm run check` verifies migrations, types, test suites, build and contract docs.

Native package installation, native adapter probing and MCP OAuth success: **not_run**, no connected synchronizer. Reports remain explicitly owner_confirmed/session_reported. No manifest source is fetched by this implementation; capability gaps are durable results. DEV-08 may consume current computed readiness while retaining this provenance, not assume a native machine probe occurred.


## 2026-12-07 native continuation

The paragraph above records the2026-12-01 unsupported-only implementation. Current source now executes bounded owner-authorized fixed-source/hash synchronization for static Skills and unauthenticated HTTP MCP. See [per-AT scope and review dispositions](../../docs/implementation-records/2026-12-07-native-tool-sync-acceptance.md), [real Codex proof](evidence/native-sync/product-native.json), and [real browser recovery](evidence/native-sync/browser/results.json).

Run `node --experimental-strip-types experiments/dev-26/verify-native-sync.ts` only in the independently authorized acceptance home referenced by the driver; it never reads/copies auth content. Run `node experiments/dev-26/verify-native-sync-ui.mjs` for isolated browser/native-draft/restart recovery with an explicit controlled afterPublish fault and chooser injection. These commands do not overwrite the user's current trial. All test cache/workspace cleanup validates owned absolute prefixes. OAuth success remains not_run; the login/credentialed transport implementation remains open, rather than being described as merely waiting for manual acceptance.
