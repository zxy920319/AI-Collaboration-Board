# Native project tool sync implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use executing-plans inline, TDD for each change and one independent security review of this new plan at the end.

**Goal:** Replace DEV26's unsupported-only synchronization with native, scoped, hash-pinned static Skill / safe HTTP MCP synchronization under explicit owner authorization.

**Architecture:** Keep requirements, authorization, immutable sync intent, native fetch/publish and runtime observation distinct. Reuse the native provider effect pattern rather than holding a SQLite transaction across network I/O. Stage only project-owned static artifacts, never run install scripts or write global user tool config. Local sources must stay inside the session's actual directory grant. HTTPS requests must reject credentials/private addresses/redirects and enforce byte/time limits. Bind resulting artifacts to exact project/entry/revision/hash and verify bytes again before runtime use. Only the current project's authorized artifacts may reach its native thread. Record native observation separately from owner/session reports; auth remains separate.

**Tech stack:** Existing TypeScript/Node/SQLite and Codex0.172.0 protocol; no new runtime packages.

User decision: owner-authorized fixed sources and SHA256, not a built-in publisher whitelist. No repeated permission question is needed for this policy. Support is finite and explicit: static one-file Skills and declarative HTTP MCP; npm/pip/shell/stdio installers remain unsupported, with clear gaps.

## Task 1: Provider feasibility and exact contract

- [x] Probe real pinned Codex with an explicitly selected static Skill outside the writable workspace, without global skill discovery changes; inspect native per-thread MCP config/status.
- [x] Resolve project-owned cache vs authorized project path based on actual protocol evidence. No global root or config mutation.
- [x] Define source/artifact/receipt/observation contract, pending/success/failure/unknown semantics and safe result redaction. Update OpenAPI/static schemas/Docs first.

## Task 2: Bounded source and artifact module

- [x] RED/GREEN local grant boundary, HTTPS DNS/peer pinning, credentials/redirect refusal, checksum/UTF8/format/size limits, atomic publication/no overwrite, separate project/version identity.
- [x] Static Skill parser rejects embedded install/dependency metadata; MCP parser accepts only declarative HTTP fields and keeps credentials out of artifacts/shared state.
- [x] Crash/retry reconciliation never runs arbitrary installation or silently marks ready.

## Task 3: Authorization and native lifecycle integration

- [x] RED/GREEN saved intent, same/new-key behavior, grant revocation and manifest changes before/after I/O, owner/session authority, provider disconnect, readonly reconciliation, restart and inactive recovery.
- [x] Inject only current project's pinned artifacts into native thread setup/turn, prove real provider sees the intended Skill and MCP state. No action outside explicit grant.
- [x] Report native observation and explicit unsupported/auth gaps in both languages; preserve original input on conflicts.

## Task 4: Accept and deliver

- [x] Full check plus actual browser/local-file/real provider evidence; review new security boundary once and fix substantive findings.
- [x] Per-AT DEV26 receipt and synchronized ticket ledger only when all required supported paths have evidence. Keep unsupported script installers and human MCP authorization explicit.
- [x] Build a new candidate once after source freeze; independently install/test without replacing the user's running local trial. Reference VM/new cold startup remains separate.

Ruling: Earlier continuation already passed393 API/143 Web/39 Desktop and closed15 tickets. This is a new bounded implementation plan, not a reason to reinterpret those old evidence identities. No new candidate has been built yet, and 4dbd65f6 remains the user's installed trial.

Global user boundary: all tickets scope-frozen; no new ticket/feature or OAuth implementation. Only existing final artifact verification/archive remains, then stop. See2026-12-07-scope-freeze-and-archive.md.

ARCHIVED AND STOPPED: frozen candidate f44a61c1,415/146/39 finalgate,8 isolated installed-lifecycle checks,3102 files/398 sources and ZIP CRC pass. Direct unpacked execution EPERM is retained asfailed, not conflated with installed runtime. All tickets remain scope-frozen; no further work authorized.
