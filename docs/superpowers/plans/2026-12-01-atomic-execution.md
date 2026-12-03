# DEV-08 atomic execution ownership

Execute inline against DEV-08, FR024/030/041/094/099/109 and AT013/022/023/058/063/073. Prerequisites: DEV07 authoritative context and DEV26 current manifest/session reports; native sync remains unsupported, not fabricated.

1. Add migration13 execution records, unique active leaf, immutable acknowledgement records, persistent workspace claims. Add context validation seam that runs inside caller transaction (no nested BEGIN). Reuse hierarchy graph/readiness/invalidation rules.
2. Authenticated claim validates own session, grant, current context/ETag/epoch/todo/leaf and unoccupied assignment. Atomically assign + increment epoch. New snapshot required after assignment changes. Owner can explicitly assign self or project session; active assignment cannot change.
3. Atomic start validates assignment/session/current published context, required tools and reported workspace. Code requires repository identity, branch/base/dirty; general allows explicit logical. Save execution + claim + ack + ticket/event/idempotency atomically. No native process launch or automatic next-ticket selection.
4. Split validates current executor or owner, context/epoch/execution, nonempty valid children and depth/cycle constraints. End old execution, release claim, increment epoch, clear assignment, create backlog children with inherited scope in one transaction. DB trigger failure proves rollback. Replay returns same children.
5. Actual HTTP concurrency/restart/browser evidence; independent review once and regression fix pass. DEV09 progress/stop/handoff and DEV10 completion follow dependencies.

Ruling: workspace labels are user-declared canonical identities per API contract; server neither reads arbitrary paths nor normalizes private host paths. Locks survive inactivity and restart until explicit business end; platform end does not send process termination signals.

## 2026-12-01 stage gate

Migration13, session-scoped claim, atomic start/ack/claim, owner assignment, split and history are implemented. 8 API business tests plus six actual browser/HTTP scenarios pass, including 20 real concurrent HTTP starts and exact replay; actual restart preserves occupancy. Trigger-injected second-child failure rolls back child, execution, epoch and claim changes. Code tasks reject wrong repository, missing baseline and unexplained dirty state. General logical workspace is explicit.

Final independent review identified one P2 owner recovery issue: disabled Agent prevented owner split. Fixed ending-only owner override after failing regression; new starts still reject disabled identities. Full check:65 API+5 web+1 desktop passes;107 documented operations. Native adapter invocation is not claimed. Dependency-result commit inclusion remains gated until DEV10 creates real completion records; no manufactured completion IDs. DEV09 receives current execution/ownership and context seams.
