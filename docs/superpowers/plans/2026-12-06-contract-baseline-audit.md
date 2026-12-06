# DEV19/20 contract baseline audit implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. One fresh final reviewer only; no implementation subagents or per-task reviewers.

**Goal:** Receive the existing0.14 retrospective/authority and local-domain contract differences with traceable documentation evidence, without implying software or release acceptance.

**Architecture:** Keep canonical OpenAPI/ticket responsibility and prose synchronized. Add a read-only standard-library semantic auditor with in-memory negative fixtures, then produce separate DEV19/20 reception tables. Reuse scoped software evidence while clearly distinguishing specification checks from runtime/provider/installer proof.

**Tech Stack:** Python standard library/unittest, existing JSON OpenAPI3.1/ticket index and Markdown build/validation, Git.

**Spec:** `docs/superpowers/plans/2026-12-06-contract-baseline-audit-design.md`; existing DEV19/20 tickets, PRD, domain/API/retrospective/security docs and ADR0006/0007/0008 are binding input.

## Global constraints and review focus

- Documentation-only acceptance; never turn reused tests, generated structure or a semantic checker into software AT pass.
- Preserve IDs, existing route/body/schema semantics, immutable source hashes and historical ADR user statements. Clarify publication LF versus raw draft/import bytes; do not silently change either runtime behavior.
- Respect JSON Schema composition: a closed outer DependencyCheck constrains its oneOf refinements. A property/item is a different instance and must have its own closure.
- Provider reply If-Match names the original provider request, while send/binding/resume use session ETag; underlying actor/thread/turn/version checks remain unchanged.
- Every current FR/AT has a code responsibility even if documentation reviews also reference it. Evidence includes source, test/report and explicit runtime/not_run limits.
- No real provider/model/account/user-directory, system configuration, merge/push/publish. Existing authorized feature branch is retained.

### Task 1: Read-only semantic contract auditor

**Files:** `AI-Collaboration-Board-Docs/tools/audit_contracts.py`, `tools/test_contract_audit.py`, canonical/prose inputs read-only until their reception tasks.
**Interfaces:** `load_baseline(root) -> dict` reads fixed package inputs; `audit_baseline(inputs) -> dict` returns errors, operation/schema/FR/AT counts, checks and documentation-only scope, without writes/network. CLI prints JSON and exits1for errors.

- [x] RED tests: current baseline exposes stale summary/ETag identity; cloned fixtures reject additionalProperties:true/empty JSON, missing code-only FR/AT ownership, a forbidden cloud route and wrong reply ETag target. A closed outer oneOf refinement is accepted; nested object properties remain independently strict.
- [x] Implement bounded schema traversal and existing documented invariants. Do not duplicate every structural check already in validate_docs or claim complete JSON Schema evaluation. Run `python -m unittest discover -s AI-Collaboration-Board-Docs/tools -p test_contract_audit.py -v`; expected synthetic cases pass and current reception gaps remain explicit.
- [x] Commit auditor and its negative evidence, without marking DEV19/20 complete.

### Task 2: DEV19 retrospective and authority reception

**Files:** `docs/16-dev19-retrospective-contract-audit.md`; bounded clarifications in `docs/13-knowledge-retrospective.md`, `docs/03-domain-data.md`, ADR0006/0007 reception notes if necessary; machine progress/ticket.
**Interfaces:** Current RetroCreate/Patch/Action, KnowledgeCandidate/revisions/approval/implementation, Context/export/recovery schema names and actual implementation evidence. User instructions remain authoritative; self-report never becomes owner-confirmed or effective merely through approval.

- [x] Walk scope/root-index/single-open/manual external creation/zero-output/immutable revisions/candidate replacement/action key/permissions/errors/idempotency and inactive recovery against schemas and code. Record separate actual findings rather than assuming old future wording means unimplemented behavior.
- [x] Produce a difference table with resolution, source/test and code-owner handoff for each assigned FR/AT. Clarify explicit LF publication versus exact draft/import source; preserve historical ADR text. Record no new model invocation or automatic action.
- [x] Run semantic audit plus docs build/check; expected DEV19 semantic rows received or explicitly assigned unresolved implementation gates, no software pass inferred. Commit documentation checkpoint.

### Task 3: DEV20 local domain/API baseline reception

**Files:** `docs/17-dev20-local-contract-audit.md`, `contracts/README.md`, `contracts/openapi.json` operation metadata, `docs/05-api-contract.md`, current domain intro, responsibility report/progress/ticket; `package.json` docs:check integration if the auditor is stable.
**Interfaces:** Existing137operation baseline,294named schemas,84FR/80AT code responsibility, exact provider-request If-Match identity. No runtime route/body change.

- [x] Correct proven91/137summary drift, provider reply target prose/machine metadata and obsolete PostgreSQL health-only statement; keep unsupported publication/platform gates qualified. Add explicit forbidden retired-route inventory.
- [x] Produce local identity/SQLite/nesting/session/tools/context/recovery strictness/version/auth/idempotency/error/response evidence table and complete responsibility mapping. Resolve documentation differences; route any implementation limitation to its code ticket.
- [x] Run all semantic negative tests, read-only CLI and existing docs build/check; expected no documentation errors with report scope explicitly not runtime/software validation. Commit reception candidate.

### Task 4: Independent reception and archive

**Files:** DEV19/20 reports/tickets, ticket index/progress/build outputs, `docs/implementation-records/2026-12-06-contract-baseline-audit.md` and bounded evidence report.
**Interfaces:** One fresh reviewer inspects the full phase range, semantic exclusions/composition, exact ETag target and per-FR/AT handoffs. Closure is documentation-only; DEV17/32/18 retain their own gates.

- [ ] Run final unit/semantic/docs checks and relevant unchanged software evidence scope; record actual commands/counts and not_run boundaries.
- [ ] One fresh read-only phase review, then one material RED-to-GREEN fix pass if needed. No re-review; preserve minor costs and declined-to-judge rulings.
- [ ] Close only DEV19/20 documentation responsibility when their differences are received; update actual counts/remaining work, archive all rulings/evidence and task completion, remove only this phase workspace. Continue DEV17 bounded integration work on the retained branch without an integration menu.
