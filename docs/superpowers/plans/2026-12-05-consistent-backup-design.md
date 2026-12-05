# DEV16 consistent physical backup and isolated restore

User authorization: continue remaining dependency-ordered development without repeated planning questions. Consume DEV15 local artifact at `3aa4355` and DEV21 bounded installer evidence; clean-machine and distribution gates remain unpassed. Existing feature branch is authorized; no main merge/push.

## Outcome and boundaries

Create an actual SQLite online backup while WAL writes continue, including attachment BLOBs and a bounded snapshot of native drafts. Validate and restore only into a new owned isolated directory. Preserve the running source and any existing destination on every failure. Restored executions/sessions/authorizations remain inactive; no provider process, model call, URL fetch or tool synchronization starts.

Current attachments live in SQLite, not a second filesystem tree. Provider homes, browser profiles, OS credentials and directory grants are not portable backup assets. Authentication is re-established deliberately after data-only recovery. Missing backup credentials and unavailable original secrets must have explicit errors or an explicit inactive-data-only report, never a silent success that implies authentication continuity.

## Decisions

- Use Node26's installed `node:sqlite.backup` online backup API, not a copy of the main database during WAL activity. Snapshot into a fresh application-owned private staging directory. A bounded deadline/progress hook aborts an unfinishable backup; partial files are not advertised as backups.
- Seal user-exported physical payloads with streaming AES-256-GCM and a user-entered passphrase derived by fixed scrypt parameters. This protects SQLite authentication verifiers and private drafts at rest; a physical database is more sensitive than the non-secret logical export. The passphrase is ephemeral, never a native draft, log, URL or sidecar. Salt/nonce/format bounds are public; authenticate the complete fixed header before accepting any plaintext as a restored package.
- Format1 contains fixed framed parts (manifest, database, optional drafts), not arbitrary extraction paths. The encrypted manifest records schema/migration checksums, database/draft lengths and SHA-256, attachment/revision counts and exclusion/inactivation policy. Size and free-space bounds are explicit; large data stream without base64 or the logical10MiB limit. No decrypted output is published until authentication and content/schema checks pass.
- Publish with an exclusive atomic operation. Never replace an existing backup or populated restore target. Password, corruption, unsupported format/schema, disk failure and missing prerequisites leave existing data intact and delete only verified owned temporary paths.
- Isolated restore validates schema/checksums/integrity/FKs, immutable original hashes, attachment bytes and lightweight hierarchy/dependency facts. It applies the same stopped execution/cleared assignment/incremented epoch/inactive session/historical effect strategy as DEV15, using SQL on the cloned database rather than exporting a huge JSON package. Effective credentials/grants/receipts are not activated. Preserve historical authors and safe original correlation.
- Native drafts require their own owner-checked bounded snapshot. A database snapshot and draft snapshot have explicit capture boundaries; no claim that an external provider action is atomic with either. Any pending/uncertain native command stays uncertain and requires owner review, not replay.
- Startup upgrade creates a verified private pre-migration snapshot before writes, uses frozen migrations/checksums, and preserves the original on failure. Automatic private upgrade rollback material stays inside the application-owned data root and uses the existing OS-protected secret mechanism; it is not an unencrypted user export. Distribution replacement/uninstall is separate from application data and remains a later installer acceptance gate.

## Acceptance

Owned tests must include committed WAL writes during backup, original attachment/revision/source/count checks, a source mutation after capture, password absence/mismatch, corrupted/truncated/authenticated-header tampering, disk shortage and injected late write failure, future schema/checksum mismatch, target collision, stopped actors and no provider calls, source/destination reopen, and migration rollback. Actual native UI uses only owned test profiles and selected temporary destinations. Real installer/upgrade/clean-machine and provider acceptance are reported separately, never inferred from unit checks.

One fresh whole-phase review after implementation; one material RED→GREEN fix pass, no re-review. No implementation subagents.
