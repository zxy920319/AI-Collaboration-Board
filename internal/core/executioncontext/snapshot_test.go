package executioncontext

import (
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"
)

func loadFixture(t *testing.T) (Content, string) {
	t.Helper()
	data, err := os.ReadFile("../../../api/compat/execution-context.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		Content Content `json:"content"`
		SHA256  string  `json:"sha256"`
	}
	if err := json.Unmarshal(data, &fixture); err != nil {
		t.Fatal(err)
	}
	return fixture.Content, fixture.SHA256
}

func TestSnapshotMatchesLegacyAndPreservesHistory(t *testing.T) {
	current, expected := loadFixture(t)
	ledger := NewLedger()
	at := time.Unix(100, 0)
	first, err := ledger.Capture(current, at)
	if err != nil || first.SHA256 != expected {
		t.Fatalf("snapshot = %q, %v; want legacy digest %q", first.SHA256, err, expected)
	}
	current.ReferenceIDs = []string{"ref-b", "ref-a", "ref-b"}
	replay, err := ledger.Capture(current, at.Add(time.Hour))
	if err != nil || replay.ID != first.ID || !replay.CreatedAt.Equal(at) {
		t.Fatalf("unchanged context created a new snapshot: %+v, %v", replay, err)
	}
	first.CanonicalJSON[0] = '!'
	current.Specs[0].Revision++
	current.Specs[0].Body = "New Spec"
	current.Specs[0].SHA256 = digest(current.Specs[0].Body)
	second, err := ledger.Capture(current, at.Add(time.Hour))
	if err != nil || second.ID == first.ID || second.SHA256 == first.SHA256 {
		t.Fatalf("published Spec did not change snapshot: %+v, %v", second, err)
	}
	saved, err := ledger.Snapshot(current.Ticket.ID, first.ID)
	if err != nil || saved.SHA256 != expected || saved.CanonicalJSON[0] != '{' ||
		!strings.Contains(string(saved.CanonicalJSON), "Spec details") {
		t.Fatalf("original snapshot changed: %+v, %v", saved, err)
	}
	if _, err := ledger.Snapshot("another-ticket", first.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("foreign snapshot returned %v", err)
	}
}

func TestStaleAcknowledgementAndWorkspaceBase(t *testing.T) {
	current, _ := loadFixture(t)
	ledger := NewLedger()
	at := time.Unix(100, 0)
	first, err := ledger.Capture(current, at)
	if err != nil {
		t.Fatal(err)
	}
	execution := Execution{
		ID: "execution", TicketID: current.Ticket.ID,
		SessionID: *current.Ticket.SessionID, AssignmentEpoch: current.Ticket.AssignmentEpoch,
	}
	workspace := Workspace{
		Host: "windows", Label: "checkout", Branch: "ticket/wu-011", RepositoryIdentityMatch: true,
		RepositoryID: "repo", BaseCommit: strings.Repeat("a", 40),
	}
	if _, err := ledger.Begin(execution, current, first.ID, workspace, at); err != nil {
		t.Fatal(err)
	}
	if err := ledger.RequireAcknowledged(execution, current, first.ID); err != nil {
		t.Fatal(err)
	}

	current.Repository.ConfigurationRevision++
	second, err := ledger.Capture(current, at.Add(time.Second))
	if err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{first.ID, second.ID} {
		if err := ledger.RequireAcknowledged(execution, current, id); !errors.Is(err, ErrStale) {
			t.Fatalf("unacknowledged context was allowed: %v", err)
		}
	}
	if _, err := ledger.Acknowledge(execution, current, first.ID, workspace, at); !errors.Is(err, ErrStale) {
		t.Fatalf("stale acknowledgement returned %v", err)
	}
	other := execution
	other.SessionID = "another-session"
	if _, err := ledger.Acknowledge(other, current, second.ID, workspace, at); !errors.Is(err, ErrAssignmentChanged) {
		t.Fatalf("foreign acknowledgement returned %v", err)
	}
	moved := workspace
	moved.Label = "different checkout"
	if _, err := ledger.Acknowledge(execution, current, second.ID, moved, at); !errors.Is(err, ErrWorkspaceBusy) {
		t.Fatalf("acknowledgement moved the checkout: %v", err)
	}

	base := workspace.BaseCommit
	workspace.BaseCommit = strings.Repeat("b", 40)
	ack, err := ledger.Acknowledge(execution, current, second.ID, workspace, at.Add(time.Second))
	if err != nil || ack.Workspace.BaseCommit != workspace.BaseCommit || ack.SnapshotSHA256 != second.SHA256 {
		t.Fatalf("fresh acknowledgement returned %+v, %v", ack, err)
	}
	if err := ledger.RequireAcknowledged(execution, current, second.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := ledger.Acknowledge(execution, current, second.ID, workspace, at.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	history, err := ledger.History(execution)
	if err != nil || len(history) != 2 || history[0].Workspace.BaseCommit != base {
		t.Fatalf("acknowledgement history changed: %+v, %v", history, err)
	}
}

func TestSnapshotRejectsUnverifiableInputs(t *testing.T) {
	at := time.Unix(100, 0)
	ledger := NewLedger()
	current, _ := loadFixture(t)
	current.Specs[0].Body = "Changed without publication"
	if _, err := ledger.Capture(current, at); !errors.Is(err, ErrChecksum) {
		t.Fatalf("mismatched publication checksum returned %v", err)
	}

	current, _ = loadFixture(t)
	current.Ticket.TaskVersion = 1 << 53
	if _, err := ledger.Capture(current, at); !errors.Is(err, ErrInvalid) {
		t.Fatalf("unsafe integer returned %v", err)
	}

	current, _ = loadFixture(t)
	current.Instruction.Body = strings.Repeat("x", maxSnapshotBytes)
	current.Instruction.SHA256 = digest(current.Instruction.Body)
	if _, err := ledger.Capture(current, at); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("oversize snapshot returned %v", err)
	}
	if len(ledger.snapshots) != 0 {
		t.Fatalf("invalid input saved %d snapshots", len(ledger.snapshots))
	}
}
