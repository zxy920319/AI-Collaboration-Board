package board

func validateTree[T any](items map[string]T, parent func(T) string) error {
	for id := range items {
		seen := map[string]bool{}
		for id != "" {
			if seen[id] {
				return ErrCycle
			}
			item, found := items[id]
			if !found {
				return ErrNotFound
			}
			seen[id] = true
			id = parent(item)
		}
		if len(seen) > maxDepth {
			return ErrInvalid
		}
	}
	return nil
}

func validateTickets(tickets map[string]Ticket) error {
	if err := validateTree(tickets, func(t Ticket) string { return t.ParentID }); err != nil {
		return err
	}
	visited := map[string]bool{}
	active := map[string]bool{}
	isAncestor := func(id, candidate string) bool {
		for id != "" {
			if id == candidate {
				return true
			}
			id = tickets[id].ParentID
		}
		return false
	}
	var visit func(string) error
	visit = func(id string) error {
		if active[id] {
			return ErrCycle
		}
		if visited[id] {
			return nil
		}
		t, ok := tickets[id]
		if !ok {
			return ErrNotFound
		}
		active[id] = true
		for _, dep := range t.DependsOn {
			if dep == "" {
				return ErrNotFound
			}
			if isAncestor(id, dep) || isAncestor(dep, id) {
				return ErrCycle
			}
			if err := visit(dep); err != nil {
				return err
			}
		}
		delete(active, id)
		visited[id] = true
		return nil
	}
	for id := range tickets {
		if err := visit(id); err != nil {
			return err
		}
	}
	return nil
}
