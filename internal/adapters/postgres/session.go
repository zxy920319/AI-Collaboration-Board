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

// SubmitResultParams identifies the validated submission and its owner.
type SubmitResultParams = submitResultParams

// SubmitResult locks the live session and actor before touching ticket rows.
// A separate statement prevents the planner from reordering the two locks.
func SubmitResult(ctx context.Context, pool *pgxpool.Pool, arg SubmitResultParams) (ExecutionResult, error) {
	var result ExecutionResult
	err := pgx.BeginTxFunc(ctx, pool, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(tx pgx.Tx) error {
		q := New(tx)
		_, err := q.lockLiveSession(ctx, lockLiveSessionParams{WorkspaceID: arg.WorkspaceID, ProjectID: arg.ProjectID, ID: arg.SessionID})
		if err != nil {
			return err
		}
		result, err = q.submitResult(ctx, arg)
		return err
	})
	if err != nil {
		return ExecutionResult{}, err
	}
	return result, nil
}
