package executioncontext

import (
	"regexp"
	"slices"
	"strings"
	"time"
)

var objectID = regexp.MustCompile("^([0-9a-f]{40}|[0-9a-f]{64})$")

// Execution identifies the already-authorized execution and its assignment.
type Execution struct {
	ID, TicketID, SessionID string
	AssignmentEpoch         uint64
}

type Workspace struct {
	Host, Label, Mode                string
	RepositoryID, Branch, BaseCommit string
	RepositoryIdentityMatch          bool
	Dirty                            bool
	DirtyHandling                    string
}

type Acknowledgement struct {
	Execution                  Execution
	SnapshotID, SnapshotSHA256 string
	Workspace                  Workspace
	RecordedAt                 time.Time
}

func (l *Ledger) Begin(execution Execution, current Content, snapshotID string, workspace Workspace, at time.Time) (Acknowledgement, error) {
	if len(l.executions[execution.ID]) != 0 {
		return Acknowledgement{}, ErrActiveExecution
	}
	ack, err := l.prepareAck(execution, current, snapshotID, workspace, at)
	if err != nil {
		return Acknowledgement{}, err
	}
	l.executions[execution.ID] = []Acknowledgement{ack}
	return ack, nil
}

func (l *Ledger) Acknowledge(execution Execution, current Content, snapshotID string, workspace Workspace, at time.Time) (Acknowledgement, error) {
	history, err := l.executionHistory(execution)
	if err != nil {
		return Acknowledgement{}, err
	}
	ack, err := l.prepareAck(execution, current, snapshotID, workspace, at)
	if err != nil {
		return Acknowledgement{}, err
	}
	last := history[len(history)-1]
	if last.Workspace.Host != ack.Workspace.Host || last.Workspace.Label != ack.Workspace.Label || last.Workspace.Mode != ack.Workspace.Mode {
		return Acknowledgement{}, ErrWorkspaceBusy
	}
	if last.SnapshotID == ack.SnapshotID && last.Workspace == ack.Workspace {
		return last, nil
	}
	l.executions[execution.ID] = append(history, ack)
	return ack, nil
}

func (l *Ledger) History(execution Execution) ([]Acknowledgement, error) {
	history, err := l.executionHistory(execution)
	return slices.Clone(history), err
}

func (l *Ledger) RequireAcknowledged(execution Execution, current Content, snapshotID string) error {
	history, err := l.executionHistory(execution)
	if err != nil {
		return err
	}
	if err := checkAssignment(execution, current.Ticket); err != nil {
		return err
	}
	if _, err := l.assertCurrent(current, snapshotID); err != nil {
		return err
	}
	if history[len(history)-1].SnapshotID != snapshotID {
		return ErrStale
	}
	return nil
}

func (l *Ledger) executionHistory(execution Execution) ([]Acknowledgement, error) {
	history := l.executions[execution.ID]
	if len(history) == 0 || history[0].Execution.TicketID != execution.TicketID {
		return nil, ErrNotFound
	}
	if history[0].Execution != execution {
		return nil, ErrAssignmentChanged
	}
	return history, nil
}

func (l *Ledger) prepareAck(execution Execution, current Content, snapshotID string, workspace Workspace, at time.Time) (Acknowledgement, error) {
	if at.IsZero() {
		return Acknowledgement{}, ErrInvalid
	}
	if err := checkAssignment(execution, current.Ticket); err != nil {
		return Acknowledgement{}, err
	}
	snapshot, err := l.assertCurrent(current, snapshotID)
	if err != nil {
		return Acknowledgement{}, err
	}
	if workspace.Mode == "" {
		workspace.Mode = "filesystem"
	}
	if strings.TrimSpace(workspace.Host) == "" || strings.TrimSpace(workspace.Label) == "" ||
		(workspace.Mode != "filesystem" && workspace.Mode != "logical") || (workspace.Dirty && strings.TrimSpace(workspace.DirtyHandling) == "") {
		return Acknowledgement{}, ErrInvalid
	}
	if current.Ticket.Type == "code" && (workspace.Mode != "filesystem" ||
		current.Repository == nil || workspace.RepositoryID == "" || workspace.RepositoryID != current.Repository.ID ||
		!workspace.RepositoryIdentityMatch || strings.TrimSpace(workspace.Branch) == "" || !objectID.MatchString(workspace.BaseCommit)) {
		return Acknowledgement{}, ErrInvalid
	}
	return Acknowledgement{
		Execution: execution, SnapshotID: snapshot.ID, SnapshotSHA256: snapshot.SHA256,
		Workspace: workspace, RecordedAt: at.UTC(),
	}, nil
}

func checkAssignment(execution Execution, ticket Ticket) error {
	sessionID := ""
	if ticket.SessionID != nil {
		sessionID = *ticket.SessionID
	}
	if execution.ID == "" || execution.TicketID != ticket.ID || execution.SessionID != sessionID || execution.AssignmentEpoch != ticket.AssignmentEpoch {
		return ErrAssignmentChanged
	}
	return nil
}
