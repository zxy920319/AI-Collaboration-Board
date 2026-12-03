# DEV-05 owner instruction authority

Execute inline with TDD against FR040/042/110, ADR0007 and DEV-05. Previous owner Spec phase has five actual browser scenarios and persisted immutable revisions. Session identity/ack integration remains dependent on DEV-06; do not simulate synchronized sessions.

## Tasks

- [ ] Failing SQLite/HTTP evidence for unique per-project document, explicit owner publication, LF/Chinese/trailing-space hash, immutable revisions, ETag/replay and active-context invalidation.
- [ ] Migration 6 for instruction drafts and immutable revisions; initialize existing and newly created projects atomically. Add the missing historical revision read contract.
- [ ] UI draft editing/current published comparison/explicit publish, durable requests, no automatic ack by reading or copying.
- [ ] Actual browser refresh/restart and failure recovery, full checks. Explicit session acknowledgement and AI rejection tests await real session grants, not a fake identity.

## Interface ruling

GET must never create a business document: migration backfills one document per existing project, Project POST initializes the new one in its transaction. The document ID in Revision is the project UUID, and document_kind=instruction distinguishes its authority. Current read includes exact published revision; history gets a separate authorized endpoint. No external AGENTS.md is edited.

2026-12-01: Migration 6 and owner instruction read/draft/publish/history implemented. Existing project backfill and new-project initialization share the database transaction. Three actual Edge scenarios pass: draft stays unpublished, new draft preserves v1, actual restart retains both. Draft/editor UI shares document command recovery with Specs but uses independent native keys. No session ack fabricated; real session grants and acknowledgement integration remain pending DEV-06.
