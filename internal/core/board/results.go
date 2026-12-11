package board

import (
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/zxy920319/witchup/internal/core/executioncontext"
)

type CompletionGate string

const (
	WorkCompleted CompletionGate = "work_completed"
	Merged        CompletionGate = "merged"
)

type ResultStatus string

const (
	Passed ResultStatus = "pass"
	Failed ResultStatus = "fail"
	NotRun ResultStatus = "not_run"
)

type AcceptanceResult struct {
	ID       string
	Status   ResultStatus
	Evidence string
}

type TestResult struct {
	Command, Evidence string
	Status            ResultStatus
	ObservedAt        time.Time
}

type Result struct {
	Body, Handoff                          string
	Artifacts                              []string
	RepositoryID, BaseCommit, ResultCommit string
	ChangedPaths                           []string
	Tests                                  []TestResult
	Unverified                             []string
}

type Submission struct {
	ID, SnapshotID, Summary string
	Acceptance              []AcceptanceResult
	Result                  Result
	SubmittedAt             time.Time
}

type Completion struct {
	Submission
	TicketID, ExecutionID, SessionID, ActorID string
	TaskVersion, AssignmentEpoch              uint64
	IntegrationVerified                       bool
}

// CompletionEvidence resolves actual Owner acceptance or verified integration
// for this exact subject. The server supplies it separately from a submission.
type CompletionEvidence interface {
	RequireOwnerAcceptance(completion Completion, criterionIDs []string) error
	RequireIntegration(completion Completion, repository executioncontext.Repository) error
}

var gitObject = regexp.MustCompile("^([0-9a-f]{40}|[0-9a-f]{64})$")

func (p *Project) Complete(match ExecutionMatch, actor Actor, submission Submission, current executioncontext.Content, evidence CompletionEvidence) (Completion, error) {
	p.work.mu.Lock()
	defer p.work.mu.Unlock()
	run, ticket, err := p.activeExecution(match, actor, false)
	if err != nil {
		return Completion{}, err
	}
	if ticket.State != InProgress || run.Blockage.unresolved() || !hasText(submission.ID) ||
		!hasText(submission.Summary) || submission.SubmittedAt.IsZero() || submission.SubmittedAt.Before(run.StartedAt) {
		return Completion{}, ErrInvalid
	}
	if _, exists := p.work.completions[submission.ID]; exists {
		return Completion{}, ErrVersion
	}
	if err := p.requireAcknowledged(run, ticket, submission.SnapshotID, current); err != nil {
		return Completion{}, err
	}
	human, err := validateAcceptance(current.Ticket.Definition.Acceptance, submission.Acceptance)
	if err != nil {
		return Completion{}, err
	}
	if !validResult(ticket.Kind, run.Workspace, submission.Result) {
		return Completion{}, ErrInvalid
	}
	submission.SubmittedAt = submission.SubmittedAt.UTC()
	completed := Completion{
		Submission: submission, TicketID: ticket.ID, ExecutionID: run.Binding.ID,
		SessionID: run.Binding.SessionID, ActorID: run.ActorID,
		TaskVersion: ticket.TaskVersion, AssignmentEpoch: ticket.AssignmentEpoch,
	}
	completed = cloneCompletion(completed)
	if len(human) != 0 {
		if evidence == nil {
			return Completion{}, ErrHumanReviewRequired
		}
		if err := evidence.RequireOwnerAcceptance(cloneCompletion(completed), human); err != nil {
			return Completion{}, err
		}
	}
	if ticket.CompletionGate == Merged {
		if evidence == nil || current.Repository == nil {
			return Completion{}, ErrMergeConfirmationRequired
		}
		repository := *current.Repository
		repository.Aliases = slices.Clone(repository.Aliases)
		if err := evidence.RequireIntegration(cloneCompletion(completed), repository); err != nil {
			return Completion{}, err
		}
		completed.IntegrationVerified = true
	}
	p.work.completions[completed.ID] = completed
	run.State, run.EndedAt = ExecutionCompleted, completed.SubmittedAt
	run.Version++
	p.work.executions[run.Binding.ID] = run
	ticket.State, ticket.Column, ticket.CompletionID = Done, DoneColumn, completed.ID
	p.saveExecutionTicket(ticket, "execution.completed", completed.Summary)
	p.invalidate(ticket.ParentID)
	return cloneCompletion(completed), nil
}

func (p *Project) Completion(ticketID, id string) (Completion, error) {
	p.work.mu.Lock()
	defer p.work.mu.Unlock()
	completion, ok := p.work.completions[id]
	if !ok || completion.TicketID != ticketID {
		return Completion{}, ErrNotFound
	}
	return cloneCompletion(completion), nil
}

func cloneCompletion(value Completion) Completion {
	value.Acceptance = slices.Clone(value.Acceptance)
	value.Result.Artifacts = slices.Clone(value.Result.Artifacts)
	value.Result.ChangedPaths = slices.Clone(value.Result.ChangedPaths)
	value.Result.Tests = slices.Clone(value.Result.Tests)
	value.Result.Unverified = slices.Clone(value.Result.Unverified)
	return value
}

func validateAcceptance(criteria []executioncontext.Criterion, results []AcceptanceResult) ([]string, error) {
	if len(criteria) == 0 || len(criteria) != len(results) {
		return nil, ErrInvalid
	}
	byID := make(map[string]AcceptanceResult, len(results))
	for _, item := range results {
		if !hasText(item.ID) || !hasText(item.Evidence) || !validStatus(item.Status) {
			return nil, ErrInvalid
		}
		byID[item.ID] = item
	}
	var human []string
	for _, criterion := range criteria {
		item, found := byID[criterion.ID]
		if !found || (criterion.Required && item.Status != Passed) {
			return nil, ErrInvalid
		}
		delete(byID, criterion.ID)
		if criterion.Required && criterion.Verification == "human" {
			human = append(human, criterion.ID)
		}
	}
	return human, nil
}

func validResult(kind Kind, workspace executioncontext.Workspace, result Result) bool {
	if !hasText(result.Handoff) || len(result.Body) > 200000 {
		return false
	}
	for _, artifact := range result.Artifacts {
		if !hasText(artifact) {
			return false
		}
	}
	for _, test := range result.Tests {
		if !hasText(test.Command) || !hasText(test.Evidence) || !validStatus(test.Status) || test.ObservedAt.IsZero() {
			return false
		}
	}
	if kind == General {
		return strings.TrimSpace(result.Body) != "" || len(result.Artifacts) != 0
	}
	if result.RepositoryID != workspace.RepositoryID || result.BaseCommit != workspace.BaseCommit ||
		!gitObject.MatchString(result.ResultCommit) || len(result.ChangedPaths) == 0 || len(result.Tests) == 0 {
		return false
	}
	for _, path := range result.ChangedPaths {
		segments := strings.Split(strings.ReplaceAll(path, "\\", "/"), "/")
		if !hasText(path) || strings.ContainsAny(path, ":\x00") || segments[0] == "" || slices.Contains(segments, "..") {
			return false
		}
	}
	return true
}

func validStatus(status ResultStatus) bool {
	return status == Passed || status == Failed || status == NotRun
}
