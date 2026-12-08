# SQLite cold reads implementation plan

> Execute inline with executing-plans, TDD, one fresh review of this new change at the end. This is a new bounded I/O change, not a re-review of the previous fixed pagination finding.

**Goal:** Reduce measured first full-text read and startup verification latency while preserving every schema, integrity, graph, transaction and durability check.

**Architecture:** Configure at most1GiB of read-only SQLite memory mapping per managed connection. Centralize the connection setting in store.ts and apply it to the live Store and startup/backup read validation connections. No database schema change or persistent application preference. SQLite's unsupported-platform/compile-limit fallback remains ordinary reads; content beyond the mapping limit also uses ordinary reads. WAL, synchronous=FULL, locks, snapshots and error handling are unchanged. Keep64MiB text-index budget separate. Record actual process memory and timings on the same4vCPU/8GiB VM.

**Evidence:** profile6 diagnostics on the exact39d1d685 candidate, using fresh project IDs in alternating modes: defaults1539/1606ms,32MiB page cache1537/1559ms,1GiB mapping499/452ms. Same read-only validation probe24355→3597ms. Thus changing query order or retaining only IDs did not solve the observed cold-read cost, while mapping did. Source/driver and raw metrics remain in experiments/dev-32/evidence.

**Known tradeoffs:** https://sqlite.org/mmap.html documents that mapped I/O faults can terminate a process, and Windows cannot shrink an actively mapped file. Do not equate read configuration with storage-fault recovery acceptance. The application uses managed private local files, immutable snapshot copies and existing crash/unknown-delivery recovery; no removal of validation or source-file protection is authorized. Actual disk-disconnect behavior remains untested. Writes still use SQLite's normal copied pages and xWrite mechanism. Recheck full recovery/lease/security tests, and close mappings before deleting owned scratch files.

- [x] Add failing real-file read-only/transaction visibility tests for the centralized configuration; observe RED.
- [x] Implement bounded connection setting in store.ts; use it in live/startup/physical validation connections. Keep existing fingerprints/checks/secret checks and migrations intact. Run focused tests and types.
- [x] Run one fresh review of this new connection change and integration boundaries; fix Important findings with RED/GREEN.
- [ ] Run full gate; build exact new candidate and validate file/source/archive identities. Run same-scale VM and actual installed lifecycle. Preserve39d1d685 and all failed baselines.
- [x] Record precise per-endpoint/cold/runtime/browser results, limits and pass/fail/not_run in the affected tickets. No publication or source push.

Execution: 13 focused tests and full385/143/33 gate passed. New test scratch cwd issue corrected and actual npm-cwd case passed. Fresh review found no actionable issue.4f6008a4 mapped program passed real host8 lifecycle and clean standard-user guest run; first Chinese487ms, project1435ms/second1327ms. Native complete home10863ms remains a recorded gap. Finaldbd1d389 changed only guide copies/source; all executable bytes identical, actual new host installation3079 hashes and6 browser checks pass. Its final exact-ZIP guest rerun is waiting for current Windows UAC; no public delivery decision yet. No source commit/push/publication.
