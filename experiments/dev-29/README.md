# DEV-29 Cross-tree attention: development snapshot

Plan: `docs/superpowers/plans/2026-12-03-attention-triage.md`; FR113/AT077.

Implemented: owner-only local derived attention, unique actual task counts, distinct ancestor carriers, original provider-turn/request mapping, latest durable decision/outbox status, cached connection/source observations, stable cursor invalidation, mobile one-column selection, safe direct action links, native draft flush before navigation, and return of scope/scroll/match-page state. No provider, external URL or file-body read is caused by attention polling.

Evidence:

- `node --experimental-strip-types --test apps/api/test/attention.test.ts`:7 cases including migration24 atomic rollback and previous checksum preservation.
- `node --test apps/web/test/attention.test.mjs`:3 cases for safe return, direct carriers and view-only mobile status.
- `node experiments/dev-29/verify-ui.mjs`:5 actual Edge390px cases in `evidence/ui-results.json` and `attention-mobile.png`. Nested multi-reason dedup, ancestor carriers, status counts, direct conversation/return/native draft, bounded older page and layout are observed.

Remaining acceptance: actual missing-source direct-return scenario and pending-original-command navigation are not yet independently demonstrated by this DEV29 browser harness. Live provider approval execution and real remote mobile device remain not_run. The local app stays loopback-only. This snapshot is not a full release sign-off; pre-merge review findings are recorded in the root development snapshot.


## Pre-merge review regressions

`node experiments/dev-29/verify-review.mjs` verifies3 actual local browser cases: context focus, connection recovery focus, and scope archival clearing. `verify-ui.mjs` now leaves Done selected before opening a match, so returning must preserve that current column. Seven material pre-merge review findings were fixed in one pass; complete details and final checks are in `docs/2026-12-03-development-snapshot.md`. Per-match causes are capped50 and report the full count; source signatures remain complete for cursor invalidation. The standalone probes import `../prepare-scratch.mjs`, so a fresh checkout does not require a pre-existing ignored tmp directory.

## Direct-processing acceptance completed

`node experiments/dev-29/verify-processing.mjs` passed3 actual local Edge390px cases in `evidence/processing-results.json` and `processing-mobile.png`: a missing native source opens the exact Reference and returns with the original reason/Done filters; a committed-save response loss preserves the exact native pending operation across direct navigation until explicit same-key replay; a delayed response arriving after navigation cannot clear the retained original command. Both replays produce one saved version each, unchanged task state and zero native sends. The fixture grants only its own temporary source directory; the interactive OS picker is not asserted.

The earlier Remaining acceptance paragraph is superseded for those local source/pending-command scenarios. Live provider approval execution and a real remote mobile device remain not_run. No product behavior change was required by these additional acceptance cases; initial harness failures were corrected pending-control expectations and a GET-vs-transition response-shape comparison, not production regressions. Independent phase review was already completed at the integration checkpoint; it is not repeated for test-only evidence additions.
