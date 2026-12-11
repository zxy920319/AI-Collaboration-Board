package board

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestLegacyHierarchyFixture(t *testing.T) {
	var f struct {
		ProjectKey   string
		ExpectedKeys []string
		Cycle        string
		History      []string
	}
	b, err := os.ReadFile(filepath.Join("..", "..", "..", "api", "compat", "board-hierarchy.json"))
	must(t, err)
	must(t, json.Unmarshal(b, &f))
	p, err := NewProject("project", f.ProjectKey, "Parity", General)
	must(t, err)
	must(t, p.SaveClassification(Classification{ID: "class", Title: "Class"}, 0))
	parent, err := p.AddTicket(Ticket{ID: "parent", Title: "Parent", ClassificationID: "class"})
	must(t, err)
	child, err := p.AddTicket(Ticket{ID: "child", Title: "Child", ParentID: parent.ID})
	must(t, err)
	if child.ClassificationID != "class" || !reflect.DeepEqual([]string{parent.Key, child.Key}, f.ExpectedKeys) {
		t.Fatalf("incorrect nesting: %+v %+v", parent, child)
	}
	historyBefore := p.History()
	current, err := p.Ticket(parent.ID)
	must(t, err)
	err = p.UpdateTicket(current.ID, current.Version, current.Title, current.Description, child.ID, "class", nil, false)
	if err == nil || err.Error() != f.Cycle {
		t.Fatalf("expected cycle, got %v", err)
	}
	if !reflect.DeepEqual(historyBefore, p.History()) {
		t.Fatal("rejected cycle wrote history")
	}
	top, err := p.Board("", "class")
	must(t, err)
	if len(top.Todo) != 1 || top.Todo[0].ID != parent.ID {
		t.Fatalf("wrong top-level board: %+v", top)
	}
	nested, err := p.Board(parent.ID, "")
	must(t, err)
	if len(nested.Todo) != 1 || nested.Todo[0].ID != child.ID {
		t.Fatalf("wrong nested board: %+v", nested)
	}
	node, err := p.Classification("class")
	must(t, err)
	node.Archived = true
	must(t, p.SaveClassification(node, node.Version))
	hidden, err := p.Board("", "")
	must(t, err)
	if len(hidden.Todo) != 0 {
		t.Fatal("archive left visible cards")
	}
	retained, err := p.Ticket(child.ID)
	must(t, err)
	if retained.ParentID != parent.ID || retained.Key != child.Key {
		t.Fatal("archive removed child history")
	}
	node, err = p.Classification("class")
	must(t, err)
	node.Archived = false
	must(t, p.SaveClassification(node, node.Version))
	restored, err := p.Board(parent.ID, "")
	must(t, err)
	if len(restored.Todo) != 1 || restored.Todo[0].ID != child.ID {
		t.Fatal("restore lost nested card")
	}
	var actions []string
	for _, ev := range p.History() {
		if ev.Action != "project.created" {
			actions = append(actions, ev.Action)
		}
	}
	if !reflect.DeepEqual(actions, f.History) {
		t.Fatalf("history: %v", actions)
	}
}

func TestDependenciesAndCapture(t *testing.T) {
	p, err := NewProject("project", "EX", "Ideas", General)
	must(t, err)
	idea, err := p.CaptureIdea("idea", "Quick capture", "Keep this note")
	must(t, err)
	if idea.TicketID != "" || len(p.tickets) != 0 {
		t.Fatal("capture created a ticket")
	}
	a, err := p.ConvertIdea(idea.ID, "a", "", "")
	must(t, err)
	replay, err := p.ConvertIdea(idea.ID, a.ID, "", "")
	must(t, err)
	if replay.Key != a.Key || len(p.tickets) != 1 {
		t.Fatal("conversion replay duplicated ticket")
	}
	b, err := p.AddTicket(Ticket{ID: "b", Title: "Dependent", DependsOn: []string{a.ID}})
	must(t, err)
	if err := p.UpdateTicket(a.ID, a.Version, a.Title, a.Description, "", "", []string{b.ID}, false); !errors.Is(err, ErrCycle) {
		t.Fatalf("expected dependency cycle: %v", err)
	}
	must(t, p.Transition(a.ID, a.Version, BlockBeforeStart, "waiting", "input"))
	blocked, err := p.Ticket(a.ID)
	must(t, err)
	if blocked.State != Blocked || blocked.Column != TodoColumn {
		t.Fatal("before-start block changed board column")
	}
	must(t, p.Transition(a.ID, blocked.Version, UnblockBeforeStart, "", ""))
	if err := p.Transition(b.ID, b.Version, Reopen, "invalid", ""); !errors.Is(err, ErrInvalid) {
		t.Fatalf("reopened todo: %v", err)
	}
}

func TestAllBoardColumns(t *testing.T) {
	p, err := NewProject("project", "EX", "Board", General)
	must(t, err)
	for _, item := range []Ticket{{ID: "a", Title: "Todo"}, {ID: "b", Title: "Working"}, {ID: "c", Title: "Done"}} {
		_, err := p.AddTicket(item)
		must(t, err)
	}
	working := p.tickets["b"]
	working.State, working.Column = InProgress, ProgressColumn
	p.tickets["b"] = working
	done := p.tickets["c"]
	done.State, done.Column = Done, DoneColumn
	p.tickets["c"] = done
	columns, err := p.Board("", "")
	must(t, err)
	if len(columns.Todo) != 1 || len(columns.InProgress) != 1 || len(columns.Done) != 1 {
		t.Fatalf("wrong columns: %+v", columns)
	}
	if err := p.UpdateProject(p.Details().Version, "Board", "", true); !errors.Is(err, ErrActiveExecution) {
		t.Fatalf("archived active project: %v", err)
	}
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func TestReorderPreservesScopeAndRejectsStaleRevision(t *testing.T) {
	p, err := NewProject("project", "EX", "Board", General)
	must(t, err)
	for _, id := range []string{"a", "b"} {
		_, err := p.AddTicket(Ticket{ID: id, Title: id})
		must(t, err)
	}
	scope := OrderScope{State: Todo, Column: TodoColumn}
	version := p.Details().Version
	if err := p.Reorder(scope, version, []string{"b", "b"}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("accepted duplicate: %v", err)
	}
	must(t, p.Reorder(scope, version, []string{"b", "a"}))
	board, err := p.Board("", "")
	must(t, err)
	if board.Todo[0].ID != "b" || board.Todo[1].ID != "a" {
		t.Fatalf("wrong board order: %+v", board)
	}
	if err := p.Reorder(scope, version, []string{"a", "b"}); !errors.Is(err, ErrVersion) {
		t.Fatalf("accepted stale board reorder: %v", err)
	}
}

func TestMoveSubtreeAndRejectClassificationCycle(t *testing.T) {
	p, err := NewProject("project", "EX", "Move", General)
	must(t, err)
	must(t, p.SaveClassification(Classification{ID: "first", Title: "First"}, 0))
	must(t, p.SaveClassification(Classification{ID: "second", Title: "Second", ParentID: "first"}, 0))
	first, err := p.Classification("first")
	must(t, err)
	first.ParentID = "second"
	if err := p.SaveClassification(first, first.Version); !errors.Is(err, ErrCycle) {
		t.Fatalf("expected classification cycle: %v", err)
	}
	parent, err := p.AddTicket(Ticket{ID: "parent", Title: "Parent", ClassificationID: "first"})
	must(t, err)
	child, err := p.AddTicket(Ticket{ID: "child", Title: "Child", ParentID: parent.ID})
	must(t, err)
	parent, err = p.Ticket(parent.ID)
	must(t, err)
	must(t, p.UpdateTicket(parent.ID, parent.Version, parent.Title, parent.Description, "", "second", nil, false))
	moved, err := p.Ticket(child.ID)
	must(t, err)
	if moved.ClassificationID != "second" || moved.ParentID != parent.ID || moved.Key != child.Key {
		t.Fatalf("invalid subtree move: %+v", moved)
	}
}

func TestMoveRejectsRestrictedSourceAncestry(t *testing.T) {
	t.Run("archived classification", func(t *testing.T) {
		p, err := NewProject("project", "EX", "Board", General)
		must(t, err)
		must(t, p.SaveClassification(Classification{ID: "parent", Title: "Parent"}, 0))
		must(t, p.SaveClassification(Classification{ID: "child", Title: "Child", ParentID: "parent"}, 0))
		parent, err := p.Classification("parent")
		must(t, err)
		parent.Archived = true
		must(t, p.SaveClassification(parent, parent.Version))
		child, err := p.Classification("child")
		must(t, err)
		attempted := child
		attempted.ParentID = ""
		before := p.History()
		if err := p.SaveClassification(attempted, child.Version); !errors.Is(err, ErrArchived) {
			t.Fatalf("expected archived source error, got %v", err)
		}
		retained, err := p.Classification("child")
		must(t, err)
		if retained != child || !reflect.DeepEqual(p.History(), before) {
			t.Fatal("rejected move changed classification or history")
		}
	})

	t.Run("cancelled ticket", func(t *testing.T) {
		p, err := NewProject("project", "EX", "Board", General)
		must(t, err)
		_, err = p.AddTicket(Ticket{ID: "parent", Title: "Parent"})
		must(t, err)
		child, err := p.AddTicket(Ticket{ID: "child", Title: "Child", ParentID: "parent"})
		must(t, err)
		parent, err := p.Ticket("parent")
		must(t, err)
		must(t, p.Transition(parent.ID, parent.Version, Cancel, "cancelled scope", ""))
		before := p.History()
		err = p.UpdateTicket(child.ID, child.Version, child.Title, child.Description, "", "", nil, false)
		if !errors.Is(err, ErrInvalidScope) {
			t.Fatalf("expected cancelled source error, got %v", err)
		}
		retained, err := p.Ticket("child")
		must(t, err)
		if !reflect.DeepEqual(retained, child) || !reflect.DeepEqual(p.History(), before) {
			t.Fatal("rejected move changed ticket or history")
		}
	})
}
