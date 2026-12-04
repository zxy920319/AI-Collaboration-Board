# DEV-15 logical export and isolated recovery — in progress

2026-12-04. Contract checkpoint `3e7d1e8`, following DEV31 local acceptance `a4a7865`. This is not a completed recovery gate. Preview, transactional Apply, inactive restoration and actual UI recovery remain pending.

## Task2 read export evidence

`apps/api/test/exports.test.ts` currently exercises7 API/SQLite scenarios in owned temporary memory stores:

- Complete54collection count/hash manifest; exact parent/child/action/source/candidate/revision/decision/context/image bytes and no token, verifier or directory root.
- Single-project complete graph and explicit Markdown download without another project's objects.
- Owner-only reads even with owner cookie plus agent bearer; corrupt original image refuses without partial data.
- Real local API start/progress/complete, owner review and explicit parent closure, immutable source hashes/acks, original result pointers and tool report/authorization history. Tool reports are observations, not proof of actual tool installation.
- Authenticated unchanged export ETag and10MiB refusal with source objects intact.
- Owned protocol-projection fixture for session-scoped messages/events/questions/turns/history/bindings and original binding/resume/send/reply effects. Every connection/attempt/cursor/native receipt sentinel stays excluded, unknown input/key is preserved, and export changes no original effect. This is a controlled protocol data fixture, not a real provider conversation or authentication pass.
- Hostile Markdown source/title remains literal; large numbers of backtick runs stay bounded without a call-stack overflow. Markdown includes all non-binary originals/history, with image metadata rather than base64 bytes. JSON is the restorable artifact.

`apps/api/test/export-contract.test.ts` checks every actual SQLite table/column inclusion/exclusion, exact payload/manifest coverage, strict source schemas, reference-graph compilation, original payload immutability and explicit restoration pointers/counters/change notes. `apps/api/scripts/sync-export-schema.mjs --check` verifies the packaged static schema graph against the canonical contract; the service never reads the Docs tree to answer an export.

Task2 complete check passed232 API /43 web /7 desktop tests, typecheck, production build and docs137operations (`tmp/dev15-task2-full-check.log`). Seven read-export scenarios and four strict contract/coverage tests passed. This establishes read export only; it is not a successful import/recovery or native UI gate.

Run from the root:

```
node --experimental-strip-types --test apps/api/test/export-contract.test.ts apps/api/test/exports.test.ts
node apps/api/scripts/sync-export-schema.mjs --check
npm run typecheck
npm run docs:build
npm run docs:check
```

No migration has changed. No provider, external URL, authorized local source file or actual user workspace is accessed by these tests. Physical WAL backup, upgrade/rollback, clean Windows installation and real provider continuity remain separate gates. The package's structural hashes are integrity checks, not signatures. Round-trip graph validation, stopped actors, historical identities without rights, transactional rollback, exact original Apply recovery and actual native UI acceptance are still required before DEV15 completion.
