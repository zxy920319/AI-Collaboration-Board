# Core HTTP contract

[OpenAPI](openapi.json) describes the implemented health endpoints and reusable v1 error and conditional-write components. The request URI selects the API version. A different version returns HTTP 404 with `UNSUPPORTED_API_VERSION` in the standard error envelope. Clients can report this error without retrying.

Regenerate the checked-in Go client with `go generate ./internal/coreclient`. Run `go test ./...` to exercise the generated client against the live handler, including storage failure and unknown versions.

The legacy write fixture in [compat/project-update.json](compat/project-update.json) exercises the real legacy API with isolated SQLite. Run `node --test apps/api/test/core-v2-contract.test.ts` from the repository root. The fixture records response status, error body, ETag and persisted effects for missing preconditions, successful writes, replay, key reuse and stale updates. The Go project handler can reuse this fixture when that route is migrated.

Health responses are plain status objects. The error and conditional-write components are for migrated business operations. The preview has no writable business routes.

## Authorization primitives

Project handlers resolve the workspace, project, operation scope, and any target session on the server before calling the authority policy. The credential verifier supplies the current identity and grant state. Audit records capture the decision and actor without credential material. The policy tests use test identities. Browser login, secure credential storage, and production audit persistence are later integration work.
