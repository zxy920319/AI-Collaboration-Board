package board

import (
	"cmp"
	"slices"
)

type OrderScope struct {
	ParentID, ClassificationID string
	State                      State
	Column                     Column
}

// Reorder changes only the positions within one exact state and board column.
// The aggregate revision prevents applying a reordering to stale membership.
func (p *Project) Reorder(scope OrderScope, expected uint64, ids []string) error {
	p.work.mu.Lock()
	defer p.work.mu.Unlock()

	if p.details.Archived {
		return ErrArchived
	}
	if p.details.Version != expected {
		return ErrVersion
	}
	if scope.State == Cancelled {
		return ErrInvalidScope
	}
	if scope.ParentID != "" {
		parent, err := p.ticket(scope.ParentID)
		if err != nil {
			return err
		}
		if err := p.ticketVisible(parent); err != nil {
			return err
		}
		if scope.ClassificationID != "" && scope.ClassificationID != parent.ClassificationID {
			return ErrInvalidScope
		}
		scope.ClassificationID = parent.ClassificationID
		for id := parent.ID; id != ""; id = p.tickets[id].ParentID {
			if p.tickets[id].State == Cancelled {
				return ErrInvalidScope
			}
		}
	}
	if err := p.classificationVisible(scope.ClassificationID); err != nil {
		return err
	}
	group := map[string]Ticket{}
	var old []Ticket
	for _, t := range p.tickets {
		if t.ParentID == scope.ParentID && t.ClassificationID == scope.ClassificationID &&
			t.State == scope.State && t.Column == scope.Column && p.ticketVisible(t) == nil {
			group[t.ID] = t
			old = append(old, t)
		}
	}
	seen := map[string]bool{}
	for _, id := range ids {
		if seen[id] {
			return ErrInvalid
		}
		seen[id] = true
		if _, ok := group[id]; !ok {
			return ErrInvalidScope
		}
	}
	if len(ids) != len(group) {
		return ErrInvalidScope
	}
	slices.SortFunc(old, comparePosition)
	same := true
	for index, id := range ids {
		if old[index].ID != id {
			same = false
			break
		}
	}
	if same {
		return nil
	}
	for index, id := range ids {
		t := group[id]
		pos := int64(index+1) * 1024
		if t.Position != pos {
			t.Position = pos
			t.Version++
			p.tickets[id] = t
		}
	}
	objectID := scope.ParentID
	if objectID == "" {
		objectID = p.details.ID
	}
	p.record(Event{ObjectID: objectID, Action: "tickets.reordered"})
	return nil
}

func comparePosition(a, b Ticket) int {
	if order := cmp.Compare(a.Position, b.Position); order != 0 {
		return order
	}
	return cmp.Compare(a.ID, b.ID)
}
