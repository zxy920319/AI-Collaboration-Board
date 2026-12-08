# Board first-screen implementation plan

> For agentic workers: use executing-plans inline, task by task. No delegation required.

**Goal:** Meet the existing 2500ms project first-screen target without changing board scope, counts, filters, ordering or dataset size.

**Architecture:** Add an authorized, version-cursor-bound `GET /projects/:id/ticket-outline` metadata projection, limited to 1000 entries per page. It contains the existing metadata fields and ticket etag, excludes descriptions, paths and execution detail. Keep `/ticket-index` and its limit100 unchanged. The client uses outlines for hierarchy and scope, and hydrates only the existing120-row display window through the existing IDs summary filter before rendering. Generation checks discard obsolete asynchronous renders. No schema migration or new dependency.

**Tech stack:** Existing Fastify/SQLite, named JSON schemas/OpenAPI, native JS and existing browser harness.

The user has authorized remaining spec/ticket work and routine implementation choices without repeated approval. This design implements the existing performance requirement. V1 measurements show reads now pass but first screen4298ms, with100 sequential summary responses totaling15.9MB. Raising thresholds, shrinking fixtures or displaying incomplete counters would violate the requirement; those approaches are excluded.

- [ ] Add failing API tests for bounded exact metadata, original etag, stable pagination, cross-project cursor rejection, mutation invalidation, authorization and unchanged summary limits.
- [ ] Add named schemas and OpenAPI route, implement projection using existing metadata/authority/transaction/stablePage boundaries. Verify focused API tests and types.
- [ ] Add failing client tests for visible-only hydration, page clamping, mismatched/stale summary rejection and response failure propagation. Implement focused loader, integrate initial hierarchy and subsequent rendering with generation checks; preserve original reorder etags and rows during errors.
- [ ] Run relevant browser hierarchy/order/filter/focus flows, full check and actual same-scale4vCPU/8GiB VM measurement. Retain all failed baselines. Only observed target flags establish performance acceptance.
- [ ] Bundle bilingual guides, rebuild exact candidate, verify actual clean installation lifecycle, update ticket evidence and known limitations.

Final review: one Important, no Critical/Minor. Older page2 hydration could write view.cards before renderVersion prevented its drawing, invalidating newer page3 hydration. A controlled real-browser response ordering reproduced failure; guard commit with current render generation, then rerun the same browser scenario and full gate. No re-review. VM performance and exact-candidate lifecycle remain independently measured gates. Existing work stays in the user-authorized working directory without commits or pushes.
