package board

import (
	"cmp"
	"slices"
	"strings"
)

type Columns struct{ Todo, InProgress, Done []Ticket }

// Board returns immediate, visible cards for the requested board level.
// An empty classification on the project board includes all root classifications.
func (p *Project) Board(parentID, classificationID string) (Columns, error) {
	p.work.mu.Lock()
	defer p.work.mu.Unlock()

	if parentID != "" {
		parent, err := p.ticket(parentID)
		if err != nil {
			return Columns{}, err
		}
		if err := p.ticketVisible(parent); err != nil {
			return Columns{}, err
		}
		if classificationID != "" && classificationID != parent.ClassificationID {
			return Columns{}, ErrInvalidScope
		}
		classificationID = parent.ClassificationID
	}
	if err := p.classificationVisible(classificationID); err != nil {
		return Columns{}, err
	}
	var all []Ticket
	for _, t := range p.tickets {
		if t.ParentID != parentID || (classificationID != "" && t.ClassificationID != classificationID) ||
			t.State == Cancelled || p.ticketVisible(t) != nil {
			continue
		}
		t.DependsOn = slices.Clone(t.DependsOn)
		all = append(all, t)
	}
	slices.SortFunc(all, comparePosition)
	var out Columns
	for _, t := range all {
		switch t.Column {
		case TodoColumn:
			out.Todo = append(out.Todo, t)
		case ProgressColumn:
			out.InProgress = append(out.InProgress, t)
		case DoneColumn:
			out.Done = append(out.Done, t)
		}
	}
	return out, nil
}

type Action string

const (
	Prepare            Action = "prepare"
	BlockBeforeStart   Action = "block_before_start"
	UnblockBeforeStart Action = "unblock_before_start"
	Cancel             Action = "cancel"
	Reopen             Action = "reopen"
)

// Transition applies administrative actions. Start and completion belong to the execution lifecycle.
func (p *Project) Transition(id string, expected uint64, action Action, reason, unblock string) error {
	p.work.mu.Lock()
	defer p.work.mu.Unlock()

	if p.details.Archived {
		return ErrArchived
	}
	t, err := p.ticket(id)
	if err != nil {
		return err
	}
	if t.Version != expected {
		return ErrVersion
	}
	if err := p.ticketVisible(t); err != nil {
		return err
	}
	for parent := t.ParentID; parent != ""; parent = p.tickets[parent].ParentID {
		if p.tickets[parent].State == Cancelled {
			return ErrInvalidScope
		}
	}
	if p.hasActive(func(candidate Ticket) bool { return p.inTicketTree(candidate.ID, id) }) {
		return ErrActiveExecution
	}
	before := t.State
	switch action {
	case Prepare:
		if before != Backlog && before != Todo {
			return ErrInvalid
		}
		t.State = Todo
	case BlockBeforeStart:
		if before != Todo || strings.TrimSpace(reason) == "" || strings.TrimSpace(unblock) == "" {
			return ErrInvalid
		}
		t.State = Blocked
	case UnblockBeforeStart:
		if before != Blocked || p.lastTransition(id) != BlockBeforeStart {
			return ErrInvalid
		}
		t.State = Todo
		if t.Column == ProgressColumn {
			t.State = InProgress
		}
	case Cancel:
		if before == Done || before == Cancelled || strings.TrimSpace(reason) == "" {
			return ErrInvalid
		}
		t.State = Cancelled
	case Reopen:
		if (before != Done && before != Cancelled) || strings.TrimSpace(reason) == "" {
			return ErrInvalid
		}
		p.reopen(&t)
	default:
		return ErrInvalid
	}
	if t.State != InProgress {
		t.Column = TodoColumn
	}
	p.saveTicketTransition(t, "ticket."+string(action), reason, unblock)
	if action == Cancel || action == Reopen {
		p.invalidate(string(action)+" "+id+": "+reason, t.ParentID)
	}
	return nil
}

func (p *Project) lastTransition(id string) Action {
	for _, ev := range slices.Backward(p.events) {
		if ev.ObjectID == id && ev.BeforeState != "" && ev.BeforeState != ev.State {
			return Action(strings.TrimPrefix(ev.Action, "ticket."))
		}
	}
	return ""
}

func (p *Project) CaptureIdea(id, title, text string) (Idea, error) {
	p.work.mu.Lock()
	defer p.work.mu.Unlock()

	if p.details.Archived {
		return Idea{}, ErrArchived
	}
	if id == "" || !validName(title) {
		return Idea{}, ErrInvalid
	}
	if _, ok := p.ideas[id]; ok {
		return Idea{}, ErrInvalid
	}
	idea := Idea{ID: id, Title: title, Text: text}
	p.ideas[id] = idea
	p.record(Event{ObjectID: id, Action: "idea.captured"})
	return idea, nil
}

func (p *Project) Ideas() []Idea {
	p.work.mu.Lock()
	defer p.work.mu.Unlock()

	var out []Idea
	for _, idea := range p.ideas {
		out = append(out, idea)
	}
	slices.SortFunc(out, func(a, b Idea) int { return cmp.Compare(a.ID, b.ID) })
	return out
}

func (p *Project) ConvertIdea(ideaID, ticketID, parentID, nodeID string) (Ticket, error) {
	p.work.mu.Lock()
	defer p.work.mu.Unlock()

	idea, ok := p.ideas[ideaID]
	if !ok {
		return Ticket{}, ErrNotFound
	}
	if idea.TicketID != "" {
		if idea.TicketID != ticketID {
			return Ticket{}, ErrInvalidScope
		}
		return p.ticket(ticketID)
	}
	ticket, err := p.addTicket(Ticket{ID: ticketID, Title: idea.Title, Description: idea.Text, ParentID: parentID, ClassificationID: nodeID})
	if err != nil {
		return Ticket{}, err
	}
	idea.TicketID = ticket.ID
	p.ideas[ideaID] = idea
	p.record(Event{ObjectID: ideaID, Action: "idea.converted"})
	return ticket, nil
}
