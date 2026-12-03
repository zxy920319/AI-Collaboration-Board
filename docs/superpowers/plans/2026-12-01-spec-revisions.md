# DEV-04 Spec revisions and references

Execute inline with TDD against FR010–013 and DEV-04. Owner task preparation has real HTTP and six browser scenarios; session grants/execution integration remain pending and are not bypassed by this work.

## Tasks

- [ ] Failing SQLite/HTTP evidence: Chinese source retained, immutable v1/v2 hashes, ETag/replay, same-project/max-five references, unfinished reference archive guard, related active-context invalidation only.
- [ ] Migration 5 for Spec drafts and immutable revisions. Use common transactional command wrapper and audited owner actions; publication is explicit and requires a change note.
- [ ] Native-draft UI for creating/editing imported text, compare current published text, explicit publish, selection of existing same-project references on cards.
- [ ] Actual browser refresh/restart and failure recovery; full checks and evidence ledger.

## Interface rulings

Existing SpecImportRequest supplies pasted body plus optional source_reference_id. Non-null references require an actual authorized Reference record, whose service is not implemented: reject instead of accepting arbitrary UUIDs. Native file import with source registration remains pending; pasted text import preserves exact UTF-8 body and hash in audit. Code preparation must reject unpublished referenced Specs. Publishing invalidates only referencing active contexts, and never reopens done tasks. Existing command wrapper keeps response ETag as internal replay metadata; strict RevisionResponse strips that field from the response body.

2026-12-01: Migration 5, strict Spec routes, immutable revision triggers, scoped reference guards and publication context-invalidated events implemented. Five actual browser scenarios pass, including Chinese draft/explicit publication/v1 comparison/card reference/restart. Root checks passed with 32 API + 4 web + 1 desktop tests before LF normalization regression; author review found and fixed immutable CRLF normalization (raw draft retained, published LF with trailing whitespace preserved), with a failing HTTP test first. File-origin registration and planning-session/execution acceptance remain pending. Review availability remains limited by the reviewer usage quota; no clean independent-review claim.

2026-12-01 broad regression found a real rebase/input race: asynchronous version review left the old form editable until a later redraw. A held HTTP rebase response reproduced editable inputs (RED), then the editor was made busy/read-only until fresh version plus durable draft acknowledgement complete. The test checks the actual PATCH body equals the new draft, not only dialog closure. Matching structure/identity review paths now also lock fields while rebasing. This follow-up must pass the full affected UI suite before declaring final checks green.
