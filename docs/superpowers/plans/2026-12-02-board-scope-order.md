# DEV-12 nested board scope, filters and conditional ordering

Execute inline against DEV12/FR050/051/052/053/055/091/092/093 and AT026/027/028/055/057 after accepted DEV10/11 evidence. Keep approved design system and native UI modules.

1. Migration18 metadata tags, safe gap positions and query index. Lightweight paginated TicketSummary index reads excerpts/paths/ownership/versions/blockage, not full task bodies; full body remains detail/context. Search uses full title/body, never excerpt-only matching. Project summary counts effective unique leaves/blocked/recent real server progress.
2. Optional exact tag metadata does not change task_version/context or invalidate accepted ancestors. Owner edit only sends changed definition fields, preserving raw unmodified definition text/IDs; durable base values permit field-level three-way rebase. Read-only blockage projection retains actual prestart/active reason regardless of attention/context acknowledgement.
3. GET/POST project ticket-order exposes collection ETag and atomically renumbers exact scope with1024 gaps under existing command transaction. Membership/versions checked, all or none, idempotent retry, no status/assignment/task_version changes. Owner-only write; agent planning cannot reorder. Existing position PATCH normalizes its own list safely.
4. Pure scope/filter helpers: default direct children; explicit aggregate descendants once with complete ancestor path; title/body query, state, executor/session, priority, tag; board/list choice and stable query/deep links. Visible matches and whole effective-leaf progress are distinct. Cancelled/archived history remains readable; no Retro column.
5. Dedicated pointer handle with capture/single pointer/marker/autoscroll/Escape; keyboard up/down equivalent. Filtered/aggregate/history views cannot initiate persistent ordering. Authoritative update moves existing DOM nodes with moveBefore/fallback focus restoration, never CSS order; reduced-motion support and one status announcement. Windowed card pages bound DOM size while keyboard moves across page boundaries keep the moved node/focus.
6. Actual two-client conflict, failed/unknown drag recovery, deep-link restart,390px and keyboard evidence; independent review once, one RED→GREEN fix pass.

Ruling: order scope includes parent+node+state+board_column. blocked-before-start and blocked-active share state but belong to different columns; ordering must not cross those origins or imply a transition. A collection endpoint closes the existing position-only API gap and checks the whole list, not a filtered subset.

Ruling: metadata-only index/summary is an additive API, not a truncated authoritative Ticket definition. Search still matches full body. Large cards are read fully on demand. Cancelled ancestor scope cannot start or mutate descendant work until explicitly reopened; history access stays read-only and available.

Modern Web Guidance: dynamic-sort and drag-and-drop retrieved/read in full (244 lines). Apply existing-node reorder, visible keyboard controls, pointer capture/cancel, reduced motion and focus/status restoration. Quote for final credit: "Reorder the existing DOM nodes into the new order. Do not recreate them."

Progress 2026-12-02: implemented steps1–5; 20 real UI/HTTP/native/database scenarios and6 focused board API tests pass, plus migration and accepted-work metadata regressions. Independent review and complete regression pending. Evidence experiments/dev-12/evidence/ui-results.json.

Final gate:20 current real browser scenarios,7 focused board API cases,94 API +9 web +1 desktop suite and full typecheck/build/docs117 passed. Two independent-review P2 fixed RED→GREEN once; old DEV01–11/26 UI flows passed. DEV13 may consume this stage evidence.
