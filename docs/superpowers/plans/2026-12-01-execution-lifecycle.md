# DEV-09 progress and execution lifecycle

Prerequisite DEV08 transaction seams and evidence. Implement after its review/fix gate.

1. Migration14 immutable progress records. Server timestamp authoritative; preserve optional client-reported time and explicit owner/session provenance. Add paginated read contract because existing contract only has POST. Reconcile ArtifactRef DTO mismatch so evidence objects are not serialized into strings. Progress checks current actor/epoch/active execution while permitting context_stale reporting; never changes task_version or infers completion.
2. Block and resume keep the same execution and directory claim. Require ticket ETag and epoch; block requires reason/unblock condition/next step. Resume requires exact current, explicitly acknowledged snapshot and tool readiness.
3. Ack validates current snapshot and workspace requirements inside transaction; cannot silently move an occupied directory. Record immutable acknowledgement and explicit per-session Instruction revision/hash.
4. Stop and handoff end old execution, release claim, increment epoch and return todo. Actor may release its own session; owner can force recovery even if Agent disabled. New assignment is owner-only and requires a concrete same-project active session for an Agent. No process signals, implicit provider send, or idle-based release.
5. Real browser/HTTP evidence for append/restart, stale progress, block/resume, handoff old-epoch rejection, retained work package, and unknown runtime. Independent final review and one regression fix pass.

Ruling: FR033 permits a current executor to release its own work although the old API route table said owner-only. Reconcile security/DTO with FR033; only owner can select a new assignee. Agent release uses new_assignee=null, not an arbitrary new identity. This preserves owner assignment authority while enabling explicit release; the tradeoff is an explicit null variant and optional new_session_id contract field.

## 2026-12-02 stage gate

DEV09 backend/lifecycle UI implemented: immutable source-labelled progress, server and client times separated; same-execution block/resume and explicit current ack; own-session release vs owner reassignment, full handoff package; explicit stop and epoch isolation. Six lifecycle API cases pass. Eleven actual browser/HTTP scenarios pass, including native draft/service restart, future client time, stale progress, block/ack/resume, handoff and old writer rejection, stop,390px, cross-client ordinary10-second polling and >50-execution conflict recovery.

Final independent review identified three P2 issues, fixed in one pass RED→GREEN: immutable full workspace declarations for each ack, paginated conflict lookup, and missing10-second polling. Migration15 adds immutable execution_ack_reports while old execution_acks remains a unique snapshot-membership index. No retrospective workspace reports are invented for legacy records. A read endpoint exposes full declarations. Polling updates ownership/progress/state panels, does not call providers, pauses during modal editing/hidden pages, preserves context preview and open acknowledgement history, and never releases based on silence. Full check71 API+5 web+1 desktop and109 documented operations passed before final regression run.
