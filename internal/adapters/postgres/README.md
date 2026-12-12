# PostgreSQL storage tests

WU-017 introduces the first isolated storage adapter. The preview binary still uses memory. Nothing runs migrations on application startup.

## Reproduce

Use PostgreSQL 17.12 with UTF-8 and a disposable test database. Set `WITCHUP_TEST_POSTGRES` in the test process environment to a connection URL for an account allowed to create schemas. Never point it at an installed instance or production data. Run `go test -count=1 -v ./internal/adapters/postgres`. Without that variable the integration test skips. The Go Core PostgreSQL job supplies a temporary service for pull requests.

The test sets a unique search path per pool, applies embedded Goose migrations, checks revision and isolation rules, rolls back the migration, reapplies it and drops only the test schema. Down removes all tables introduced by that migration. Use it only on disposable data.

Regenerate the checked-in pgx/v5 queries with `sqlc generate` from the repository root using sqlc 1.29.0. Edit queries.sql and the migration sources, then regenerate. Go module versions are pinned in go.mod.

## Boundaries

- Workspace and actor IDs scope project access. Composite foreign keys reject grants and publication authors from other workspaces. Callers must still authorize the operation and validate domain inputs before persistence.
- Versioned mutations return pgx.ErrNoRows for stale, missing or ineligible rows. Resolve visibility before translating this to an HTTP error. The queries accept a pool or transaction.
- Publishing normalizes line endings, snapshots draft content, hashes UTF-8 bytes and advances the current pointer in one SQL statement. Draft edits leave the current revision intact. Published history and context snapshots reject row edits and deletion.
- StoreSnapshot accepts canonical bytes produced by the context ledger. A duplicate digest for the same project and ticket keeps its original ID. Read it with FindSnapshot. The database checks the embedded ticket ID and hash. Resolving the ticket within the project remains the caller's responsibility until the ticket store is integrated.
- This slice excludes credential issuance, session and execution persistence, the transactional outbox, import and production cutover. No legacy credentials or data are copied.
