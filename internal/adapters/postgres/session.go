package postgres

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

// EndSession takes the session lock before looking for work. At READ COMMITTED
// the second statement sees claims that committed while the first waited.
func EndSession(ctx context.Context, pool *pgxpool.Pool, workspace, project, session uuid.UUID) error {
	return pgx.BeginTxFunc(ctx, pool, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(tx pgx.Tx) error {
		q := New(tx)
		if _, err := q.endSession(ctx, endSessionParams{WorkspaceID: workspace, ProjectID: project, ID: session}); err != nil {
			return err
		}
		return q.stopSessionWork(ctx, stopSessionWorkParams{WorkspaceID: workspace, ProjectID: project, SessionID: pgtype.UUID{Bytes: session, Valid: true}})
	})
}
