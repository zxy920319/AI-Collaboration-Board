# Core HTTP contract

[OpenAPI](openapi.json) describes the implemented health endpoints and reusable v1 error and conditional-write components. The request URI selects the API version. A different version returns HTTP 404 with `UNSUPPORTED_API_VERSION` in the standard error envelope. Clients can report this error without retrying.

Regenerate the checked-in Go client with `go generate ./internal/coreclient`. Run `go test ./...` to exercise the generated client against the live handler, including storage failure and unknown versions.

The legacy write fixture in [compat/project-update.json](compat/project-update.json) exercises the real legacy API with isolated SQLite. Run `node --test apps/api/test/core-v2-contract.test.ts` from the repository root. The fixture records response status, error body, ETag and persisted effects for missing preconditions, successful writes, replay, key reuse and stale updates. The Go project handler can reuse this fixture when that route is migrated.

Health responses are plain status objects. The error and conditional-write components are for migrated business operations. The preview has no writable business routes.

## Authorization primitives

Project handlers resolve the workspace, project, operation scope, and any target session on the server before calling the authority policy. The credential verifier supplies the current identity and grant state. Audit records capture the decision and actor without credential material. The policy tests use test identities. Browser login, secure credential storage, and production audit persistence are later integration work.

## Board domain fixture

The Go project aggregate keeps classification and ticket hierarchy changes together with their events. Guarded moves preserve inherited classifications and reject cycles. Archiving hides branches while preserving their records. Capturing an Idea stores the note; an explicit conversion creates its linked ticket.

The Go and legacy SQLite tests replay the same [board hierarchy fixture](compat/board-hierarchy.json). The aggregate is process-local and intended for the M1 port. The production persistence and HTTP entry points are integrated with subsequent acceptance work.

## Versioned project context

Instructions and Specs publish immutable revisions with an explicit current pointer. Draft edits leave the published revision intact. Imported Specs keep the original text and source Reference snapshot. Reference links are scoped to the project, and URL References require a hostname. Archiving a Spec checks for unfinished tickets linked to it within the same project transaction. Decisions retain their per-ticket history.

Tool manifests store pinned source, version, checksum, and adapter metadata. Credential-bearing tool URLs are rejected and credentials stay outside the manifest. The [publication fixture](compat/versioned-requirements.json) runs against both Go and legacy SQLite. Context snapshots and execution acknowledgement follow in WU-011.
