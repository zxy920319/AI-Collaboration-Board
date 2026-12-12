# PostgreSQL storage tests

WU-017 and WU-018 provide isolated PostgreSQL repositories. The preview binary still uses memory. Nothing runs migrations on application startup.

## Reproduce

Use PostgreSQL 17.12 with UTF-8 and a disposable test database. Set `WITCHUP_TEST_POSTGRES` in the test process environment to a connection URL for an account allowed to create schemas. Never point it at an installed instance or production data. Run `go test -count=1 -v ./internal/adapters/postgres`. Without that variable the integration test skips. The Go Core PostgreSQL job supplies a temporary service for pull requests.

The test sets a unique search path per pool, applies embedded Goose migrations, checks revision and isolation rules, rolls back the migration, reapplies it and drops only the test schema. Down removes all tables introduced by that migration. Use it only on disposable data.

Regenerate the checked-in pgx/v5 queries with `sqlc generate` from the repository root using sqlc 1.29.0. Edit queries.sql, work.sql and the migration sources, then regenerate. Go module versions are pinned in go.mod.

## Boundaries

- Workspace and actor IDs scope project access. Composite foreign keys reject grants and publication authors from other workspaces. Callers must still authorize the operation and validate domain inputs before persistence.
- Versioned mutations return pgx.ErrNoRows for stale, missing or ineligible rows. Resolve visibility before translating this to an HTTP error. The queries accept a pool or transaction.
- Publishing normalizes line endings, snapshots draft content, hashes UTF-8 bytes and advances the current pointer in one SQL statement. Draft edits leave the current revision intact. Published history and context snapshots reject row edits and deletion.
- StoreSnapshot accepts canonical bytes produced by the context ledger. A duplicate digest for the same project and ticket keeps its original ID. Read it with FindSnapshot. The database checks the embedded ticket ID and hash. Resolving the ticket within the project remains the caller's responsibility until the ticket store is integrated.
- This slice excludes credential issuance, the transactional outbox, import and production cutover. No legacy credentials or data are copied.

## Execution storage

Migration 00002 adds the ticket ownership and state fields used for execution. The caller supplies authorized identities, project and ticket IDs, validated snapshots, and results that have already met the domain acceptance and merge gates. This adapter does not expose an HTTP endpoint. It stores attachment metadata only. Keep blob content, credentials and private drafts out of these queries.

- ClaimTicket compares the row version and requires an unclaimed ticket and active session. It changes ownership only. StartExecution checks the primary session and binds the snapshot to the same ticket and project. Additional collaborator registration remains in the domain layer.
- EndSession takes a session lock in a transaction before stopping active runs and releasing unfinished work. A new claim needs the updated ticket version. SubmitResult first locks the live session and actor, then commits execution completion, ticket completion and the result in the same transaction. Both paths lock the session before the ticket. Ticket rows reject direct deletion even before the first execution. It does not update parents.
- Receipts belong to executions so integration evidence can precede a result. Retrospectives store each report revision including source references. Payloads use JSON to preserve escaped characters. Session and execution bindings cannot be rewritten. Results, receipts, reports, attachment metadata and audit events reject updates and deletes.
- AuditAfter reads committed events by project position. Advance the cursor to the last row returned. Project-local counter updates serialize allocation through commit and roll back with failed writes. Audit records contain identifiers and actions, excluding report contents. External delivery is separate work in WU-019.

The integration test races two physical connections, releases and reclaims work, forces foreign key and audit failures, and compares twelve concurrent receipts with their audit entries. Goose DownTo(0) removes the test tables before a fresh Up. Dropping migration 00002 destroys its stored execution history. Use disposable schemas only.
