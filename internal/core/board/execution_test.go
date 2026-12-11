package board

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/zxy920319/witchup/internal/core/executioncontext"
)

var testTime = time.Unix(100, 0).UTC()

func requireOK(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func workProject(t *testing.T, kind Kind) *Project {
	t.Helper()
	p, err := NewProject("project", "EXEC", "Execution lifecycle", kind)
	requireOK(t, err)
	for _, id := range []string{"one", "two"} {
		_, err := p.RegisterSession(id, "agent-"+id, testTime)
		requireOK(t, err)
	}
	return p
}

func currentWork(ticket Ticket, rules string) executioncontext.Content {
	var sessionID, parentID *string
	if ticket.PrimarySessionID != "" {
		sessionID = &ticket.PrimarySessionID
	}
	if ticket.ParentID != "" {
		parentID = &ticket.ParentID
	}
	content := executioncontext.Content{
		SchemaVersion: 2,
		Ticket: executioncontext.Ticket{
			ID: ticket.ID, Key: ticket.Key, TaskVersion: ticket.TaskVersion,
			AssignmentEpoch: ticket.AssignmentEpoch, Type: string(ticket.Kind),
			SessionID: sessionID, ParentTicketID: parentID,
			Definition: executioncontext.Definition{Description: ticket.Description,
				Acceptance: []executioncontext.Criterion{{ID: "AC-1", Text: "Verified", Required: true}}},
		},
		Instruction:        executioncontext.Publication{Revision: 1, Body: rules, SHA256: fmt.Sprintf("%x", sha256.Sum256([]byte(rules)))},
		DefaultInstruction: executioncontext.Publication{SHA256: fmt.Sprintf("%x", sha256.Sum256(nil))},
	}
	if ticket.Kind == Code {
		content.Repository = &executioncontext.Repository{ID: "repo", CanonicalURL: "https://example.test/work.git", ConfigurationRevision: 1, IntegrationBranch: "main"}
	}
	return content
}

func capture(t *testing.T, p *Project, current executioncontext.Content) string {
	t.Helper()
	snapshot, err := p.CaptureContext(current, testTime)
	requireOK(t, err)
	return snapshot.ID
}

func ticketMatch(ticket Ticket) TicketMatch {
	return TicketMatch{ID: ticket.ID, Version: ticket.Version, AssignmentEpoch: ticket.AssignmentEpoch}
}

func runMatch(t *testing.T, p *Project, run Execution) ExecutionMatch {
	t.Helper()
	ticket, err := p.Ticket(run.Binding.TicketID)
	requireOK(t, err)
	return ExecutionMatch{ID: run.Binding.ID, TicketVersion: ticket.Version, AssignmentEpoch: ticket.AssignmentEpoch}
}

func startWork(t *testing.T, p *Project, ticket Ticket, current executioncontext.Content, sessionID string) (Execution, executioncontext.Content) {
	t.Helper()
	claimed, err := p.Claim(ticketMatch(ticket), sessionID, capture(t, p, current), current)
	requireOK(t, err)
	current.Ticket.AssignmentEpoch, current.Ticket.SessionID = claimed.AssignmentEpoch, &claimed.PrimarySessionID
	work := executioncontext.Workspace{Host: "host", Label: ticket.ID + "-" + sessionID, Mode: "logical"}
	if ticket.Kind == Code {
		work = executioncontext.Workspace{Host: "host", Label: ticket.ID + "-" + sessionID, RepositoryID: "repo",
			Branch: "work/" + ticket.ID, BaseCommit: strings.Repeat("a", 40), RepositoryIdentityMatch: true}
	}
	run, err := p.Start(ticketMatch(claimed), Actor{SessionID: sessionID}, ticket.ID+"-execution-"+sessionID, capture(t, p, current), current, checkedWorkspace(work), testTime)
	requireOK(t, err)
	return run, current
}

func checkedWorkspace(workspace executioncontext.Workspace) WorkspaceReport {
	workspace.ChecksSummary = "Verified checkout"
	return WorkspaceReport{Workspace: workspace}
}

func submissionFor(run Execution) Submission {
	return Submission{
		ID: "result", SnapshotID: run.AcknowledgedSnapshotID, Summary: "Acceptance passed",
		SubmittedAt: testTime.Add(time.Minute),
		Acceptance:  []AcceptanceResult{{ID: "AC-1", Status: Passed, Evidence: "Verified"}},
		Result:      Result{Body: "Reviewed output", Handoff: "Read output"},
	}
}

func TestSimultaneousClaimAndStartHaveOneWinner(t *testing.T) {
	p := workProject(t, General)
	ticket, err := p.AddTicket(Ticket{ID: "work", Title: "Work"})
	requireOK(t, err)
	current := currentWork(ticket, "Rules")
	snapshotID := capture(t, p, current)
	match := ticketMatch(ticket)

	var wg sync.WaitGroup
	outcomes := make(chan error, 2)
	ready := make(chan struct{})
	for _, session := range []string{"one", "two"} {
		wg.Go(func() {
			<-ready
			_, err := p.Claim(match, session, snapshotID, current)
			outcomes <- err
		})
	}
	close(ready)
	wg.Wait()
	close(outcomes)
	successes := 0
	for err := range outcomes {
		if err == nil {
			successes++
		} else if !errors.Is(err, ErrAssignmentChanged) {
			t.Fatalf("concurrent claim returned %v", err)
		}
	}
	claimed, err := p.Ticket(ticket.ID)
	requireOK(t, err)
	if successes != 1 || claimed.AssignmentEpoch != 1 || claimed.State != Todo {
		t.Fatalf("claims = %d, ticket = %+v", successes, claimed)
	}

	current = currentWork(claimed, "Rules")
	snapshotID = capture(t, p, current)
	match = ticketMatch(claimed)
	outcomes = make(chan error, 2)
	ready = make(chan struct{})
	for _, id := range []string{"first", "second"} {
		wg.Go(func() {
			<-ready
			_, err := p.Start(match, Actor{SessionID: claimed.PrimarySessionID}, id, snapshotID, current, checkedWorkspace(executioncontext.Workspace{Host: "host", Label: "checkout", Mode: "logical"}), testTime)
			outcomes <- err
		})
	}
	close(ready)
	wg.Wait()
	close(outcomes)
	successes = 0
	for err := range outcomes {
		if err == nil {
			successes++
		} else if !errors.Is(err, ErrVersion) {
			t.Fatalf("concurrent start returned %v", err)
		}
	}
	if successes != 1 {
		t.Fatalf("starts succeeded %d times", successes)
	}
}

func TestSessionEndDoesNotCompleteAndReleasesWorkspace(t *testing.T) {
	p := workProject(t, Code)
	ticket, err := p.AddTicket(Ticket{ID: "work", Title: "Work"})
	requireOK(t, err)
	current := currentWork(ticket, "Rules")
	run, current := startWork(t, p, ticket, current, "one")

	requireOK(t, p.EndSession(Actor{SessionID: "one"}, "one", testTime.Add(time.Second)))
	stopped, err := p.Execution(run.Binding.ID)
	requireOK(t, err)
	after, err := p.Ticket(ticket.ID)
	requireOK(t, err)
	if stopped.State != ExecutionStopped || after.State != Todo || after.CompletionID != "" || after.AssigneeID != "" {
		t.Fatalf("session end produced ticket %+v and execution %+v", after, stopped)
	}
	if _, err := p.Complete(runMatch(t, p, run), Actor{SessionID: "one"}, submissionFor(run), current, nil); !errors.Is(err, ErrExecutionEnded) {
		t.Fatalf("ended execution submitted a result: %v", err)
	}
	current = currentWork(after, "Rules")
	after, err = p.Claim(ticketMatch(after), "two", capture(t, p, current), current)
	requireOK(t, err)
	current = currentWork(after, "Rules")
	restarted, err := p.Start(ticketMatch(after), Actor{SessionID: "two"}, "restart", capture(t, p, current), current, checkedWorkspace(run.Workspace), testTime.Add(time.Second))
	requireOK(t, err)
	if restarted.Workspace != run.Workspace {
		t.Fatal("released workspace unavailable")
	}
}

func TestStaleResultRequiresFreshAcknowledgementAndParentRemainsOpen(t *testing.T) {
	p := workProject(t, General)
	parent, err := p.AddTicket(Ticket{ID: "parent", Title: "Phase"})
	requireOK(t, err)
	ticket, err := p.AddTicket(Ticket{ID: "work", Title: "Work", ParentID: parent.ID})
	requireOK(t, err)
	current := currentWork(ticket, "Original rules")
	current.Ancestors = []executioncontext.Ancestor{{TicketID: parent.ID, TaskVersion: parent.TaskVersion}}
	run, current := startWork(t, p, ticket, current, "one")
	actor := Actor{SessionID: "one"}

	current.Instruction = currentWork(ticket, "Updated rules").Instruction
	current.Instruction.Revision++
	newSnapshot := capture(t, p, current)
	report, err := p.ReportProgress(runMatch(t, p, run), actor, Progress{ID: "progress", Summary: "Work observed", RecordedAt: testTime}, current)
	requireOK(t, err)
	if !report.ContextStale {
		t.Fatal("stale progress was not labeled")
	}
	pending := submissionFor(run)
	for _, snapshot := range []string{run.AcknowledgedSnapshotID, newSnapshot} {
		pending.SnapshotID = snapshot
		if _, err := p.Complete(runMatch(t, p, run), actor, pending, current, nil); !errors.Is(err, executioncontext.ErrStale) {
			t.Fatalf("unacknowledged result returned %v", err)
		}
		if _, err := p.Completion(ticket.ID, pending.ID); !errors.Is(err, ErrNotFound) {
			t.Fatalf("stale result left a completion: %v", err)
		}
	}
	oldProgress, err := p.ExecutionProgress(run.Binding.ID)
	requireOK(t, err)
	if len(oldProgress) != 1 || oldProgress[0] != report {
		t.Fatalf("stale submission changed prior progress: %+v", oldProgress)
	}
	_, err = p.Acknowledge(runMatch(t, p, run), actor, newSnapshot, current, checkedWorkspace(run.Workspace), testTime.Add(time.Second))
	requireOK(t, err)
	pending.Result.Artifacts = []string{"example"}
	completed, err := p.Complete(runMatch(t, p, run), actor, pending, current, nil)
	requireOK(t, err)
	pending.Result.Artifacts[0] = "changed by caller"
	completed.Result.Artifacts[0] = "changed by reader"
	read, err := p.Completion(ticket.ID, completed.ID)
	requireOK(t, err)
	after, err := p.Ticket(ticket.ID)
	requireOK(t, err)
	parent, err = p.Ticket(parent.ID)
	requireOK(t, err)
	if read.Result.Artifacts[0] != "example" || after.State != Done || after.CompletionID != read.ID || parent.State == Done {
		t.Fatalf("unexpected completion or parent state: %+v, %+v, %+v", read, after, parent)
	}
}

func TestBlockResumeAndHandoffPreserveExecutionBinding(t *testing.T) {
	p := workProject(t, General)
	ticket, err := p.AddTicket(Ticket{ID: "work", Title: "Work"})
	requireOK(t, err)
	run, current := startWork(t, p, ticket, currentWork(ticket, "Rules"), "one")
	actor := Actor{SessionID: "one"}
	requireOK(t, p.Block(runMatch(t, p, run), actor, Blockage{Reason: "Blocked", UnblockCondition: "Fixed", NextStep: "Continue", BlockedAt: testTime}))
	if _, err := p.Complete(runMatch(t, p, run), actor, submissionFor(run), current, nil); !errors.Is(err, ErrInvalid) {
		t.Fatalf("blocked execution completed: %v", err)
	}
	requireOK(t, p.Resume(runMatch(t, p, run), actor, run.AcknowledgedSnapshotID, current, testTime.Add(time.Second)))
	handoff := Handoff{Summary: "Current results", NextStep: "Verify", Reason: "Transfer", TargetSessionID: "two"}
	if err := p.Handoff(runMatch(t, p, run), actor, handoff, testTime); !errors.Is(err, ErrForbidden) {
		t.Fatalf("agent reassigned work: %v", err)
	}
	requireOK(t, p.Handoff(runMatch(t, p, run), Actor{OwnerID: "owner"}, handoff, testTime.Add(time.Minute)))
	after, err := p.Ticket(ticket.ID)
	requireOK(t, err)
	stopped, err := p.Execution(run.Binding.ID)
	requireOK(t, err)
	if after.State != Todo || after.PrimarySessionID != "two" || after.AssignmentEpoch != run.Binding.AssignmentEpoch+1 || stopped.Handoff != handoff {
		t.Fatalf("handoff left inconsistent state: %+v, %+v", after, stopped)
	}
}

func TestResultGatesFailWithoutTrustedEvidence(t *testing.T) {
	p := workProject(t, Code)
	ticket, err := p.AddTicket(Ticket{ID: "work", Title: "Work"})
	requireOK(t, err)
	current := currentWork(ticket, "Rules")
	current.Ticket.Definition.Acceptance[0].Verification = "human"
	run, current := startWork(t, p, ticket, current, "one")
	pending := submissionFor(run)
	pending.Result.RepositoryID = run.Workspace.RepositoryID
	pending.Result.BaseCommit = run.Workspace.BaseCommit
	pending.Result.ResultCommit = strings.Repeat("b", 40)
	pending.Result.ChangedPaths = []string{"internal/change.go"}
	pending.Result.Tests = []TestResult{{Command: "go test ./...", Evidence: "Passed", Status: Passed, ObservedAt: testTime}}
	actor := Actor{SessionID: "one"}
	if _, err := p.Complete(runMatch(t, p, run), actor, pending, current, nil); !errors.Is(err, ErrHumanReviewRequired) {
		t.Fatalf("submission supplied its own review: %v", err)
	}
	verifier := &testResultEvidence{integrationErr: ErrMergeConfirmationRequired}
	if _, err := p.Complete(runMatch(t, p, run), actor, pending, current, verifier); !errors.Is(err, ErrMergeConfirmationRequired) {
		t.Fatalf("unverified result accepted: %v", err)
	}
	if _, err := p.Completion(ticket.ID, pending.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("failed verification stored completion: %v", err)
	}
	verifier.integrationErr = nil
	completed, err := p.Complete(runMatch(t, p, run), actor, pending, current, verifier)
	requireOK(t, err)
	if !completed.IntegrationVerified || verifier.subject.Result.ResultCommit != pending.Result.ResultCommit || verifier.subject.SnapshotID != pending.SnapshotID {
		t.Fatalf("verification did not bind the exact submission: %+v", completed)
	}
}

type testResultEvidence struct {
	integrationErr error
	subject        Completion
}

func (*testResultEvidence) RequireOwnerAcceptance(_ Completion, ids []string) error {
	if len(ids) != 1 || ids[0] != "AC-1" {
		return ErrHumanReviewRequired
	}
	return nil
}

func (v *testResultEvidence) RequireIntegration(completion Completion, repository executioncontext.Repository) error {
	if repository.ID != completion.Result.RepositoryID || repository.IntegrationBranch != "main" {
		return ErrMergeConfirmationRequired
	}
	v.subject = completion
	return v.integrationErr
}

func TestLinkedSessionEndPreservesOtherExecution(t *testing.T) {
	p := workProject(t, General)
	ticket, err := p.AddTicket(Ticket{ID: "work", Title: "Work"})
	requireOK(t, err)
	first, current := startWork(t, p, ticket, currentWork(ticket, "Rules"), "one")
	ticket, err = p.Ticket(ticket.ID)
	requireOK(t, err)
	ticket, err = p.Claim(ticketMatch(ticket), "two", capture(t, p, current), current)
	requireOK(t, err)
	second, err := p.Start(ticketMatch(ticket), Actor{SessionID: "two"}, "second", capture(t, p, current), current, checkedWorkspace(executioncontext.Workspace{Host: "host", Label: "other checkout"}), testTime)
	requireOK(t, err)
	if err := p.Stop(runMatch(t, p, first), Actor{SessionID: "two"}, "Wrong participant", false, testTime); !errors.Is(err, ErrForbidden) {
		t.Fatalf("wrong session could stop another execution: %v", err)
	}
	requireOK(t, p.EndSession(Actor{SessionID: "one"}, "one", testTime.Add(time.Second)))
	ticket, err = p.Ticket(ticket.ID)
	requireOK(t, err)
	live, err := p.Execution(second.Binding.ID)
	requireOK(t, err)
	if ticket.State != InProgress || ticket.AssignmentEpoch != second.Binding.AssignmentEpoch || live.State != ExecutionActive {
		t.Fatalf("ending first session changed peer execution: %+v, %+v", ticket, live)
	}
	completion, err := p.Complete(runMatch(t, p, second), Actor{SessionID: "two"}, submissionFor(second), current, nil)
	requireOK(t, err)
	requireOK(t, p.EndSession(Actor{SessionID: "two"}, "two", testTime.Add(2*time.Minute)))
	ticket, err = p.Ticket(ticket.ID)
	requireOK(t, err)
	if ticket.State != Done || ticket.CompletionID != completion.ID {
		t.Fatalf("ending session changed accepted result: %+v", ticket)
	}
}

func TestWorkspaceConfirmsAcceptedDependency(t *testing.T) {
	p := workProject(t, General)
	first, err := p.AddTicket(Ticket{ID: "prerequisite", Title: "Prerequisite"})
	requireOK(t, err)
	run, current := startWork(t, p, first, currentWork(first, "Rules"), "one")
	completed, err := p.Complete(runMatch(t, p, run), Actor{SessionID: "one"}, submissionFor(run), current, nil)
	requireOK(t, err)

	next, err := p.AddTicket(Ticket{ID: "next", Title: "Next", DependsOn: []string{first.ID}})
	requireOK(t, err)
	current = currentWork(next, "Rules")
	current.Ticket.Definition.DependsOnIDs = next.DependsOn
	current.Dependencies = []executioncontext.Dependency{{TicketID: first.ID, CompletionID: &completed.ID, Summary: completed.Summary}}
	next, err = p.Claim(ticketMatch(next), "two", capture(t, p, current), current)
	requireOK(t, err)
	current.Ticket.AssignmentEpoch = next.AssignmentEpoch
	current.Ticket.SessionID = &next.PrimarySessionID
	snapshot := capture(t, p, current)
	report := checkedWorkspace(executioncontext.Workspace{Host: "host", Label: "next"})
	actor := Actor{SessionID: "two"}
	if _, err := p.Start(ticketMatch(next), actor, "next-run", snapshot, current, report, testTime.Add(time.Minute)); !errors.Is(err, ErrDependencyNotDone) {
		t.Fatalf("dependency inclusion was not checked: %v", err)
	}
	report.Dependencies = []DependencyCheck{{TicketID: first.ID, CompletionID: completed.ID, Included: true, Evidence: "Accepted output is present"}}
	_, err = p.Start(ticketMatch(next), actor, "next-run", snapshot, current, report, testTime.Add(time.Minute))
	requireOK(t, err)
}
