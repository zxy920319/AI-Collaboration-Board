# Streamed graph projection follow-up

User scope: continue cold-start performance work without weakening full validation or waiting for trial feedback.

Evidence: schema28 current new-process reopen of the retained10-project/100000-ticket/20000-node fixture is4899.9ms, of which2381.8ms is preflight; first27→28 upgrade is14732.8ms and remains separate. These are host diagnostics, not reference VM/OS-reboot acceptance.

Bounded hypothesis: graph SQL computes each `json_extract` in both the length test and selected value, giving four body evaluations per ticket. A streaming coroutine projection can compute the two adjacency values once while retaining both400000-character SQL guards, early edge-budget stop, all graph checks and transaction/secret/schema/integrity checks. No validation-result cache or skipped check is planned.

1. Save current helper as benchmark baseline. Tighten work-count regression to two body evaluations per row; obtain RED. Keep early-stop and120000-vertex/500000-edge budgets.
2. Introduce a non-flattened streaming subquery with SQLite OFFSET0, preserving order-independent semantics and per-field limits; obtain GREEN. Runtime tests guard the optimization rather than relying on an undocumented performance assumption.
3. Alternate old/new validation against the same isolated connection and fixture; record work and timings. Reopen samples remain host diagnostics; do not claim2500ms or reference VM acceptance if unmet.
4. Run relevant backup/import/recovery regressions and full gate, then one independent focused review under executing-plans/requesting-code-review. Freeze/build only after all implementation scopes finish; retain the user's installed trial.

Closed implementation/verification:3 scale tests, independent367-case equivalence review and final415/146/39 gate passed. No overall2500ms or reference-VM pass. Global scope freeze applies; finish artifact archive and stop.
