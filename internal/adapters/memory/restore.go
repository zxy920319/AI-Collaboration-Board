package memory

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"sync"

	"github.com/google/uuid"
	"github.com/zxy920319/witchup/internal/core/recovery"
)

// RestoreTarget is an isolated M1 target, bound to one empty owner workspace.
// Historical records remain inert. There are no live session, credential,
// lease, grant, delivery or execution stores in this adapter.
type RestoreTarget struct {
	mu               sync.Mutex
	workspace, owner string
	key, hash        string
	report           recovery.Report
	history          []byte
}

func NewRestoreTarget(workspace, owner string) *RestoreTarget {
	return &RestoreTarget{workspace: workspace, owner: owner}
}
func (t *RestoreTarget) Empty(workspace, owner string) (bool, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if workspace != t.workspace || owner != t.owner {
		return false, recovery.ErrDenied
	}
	return t.history == nil, nil
}

// Restore consumes a fully validated schema-2 bundle from Transfer.Apply.
func (t *RestoreTarget) Restore(workspace, owner, key, hash string, data []byte) (recovery.Report, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if workspace != t.workspace || owner != t.owner || owner == "" || key == "" {
		return recovery.Report{}, recovery.ErrDenied
	}
	if fmt.Sprintf("%x", sha256.Sum256(data)) != hash {
		return recovery.Report{}, recovery.ErrChecksum
	}
	if t.history != nil {
		if t.key != key {
			return recovery.Report{}, recovery.ErrNotEmpty
		}
		if t.hash != hash {
			return recovery.Report{}, recovery.ErrConflict
		}
		return t.report, nil
	}
	var bundle struct{ Payload map[string][]json.RawMessage }
	if err := json.Unmarshal(data, &bundle); err != nil || bundle.Payload == nil {
		return recovery.Report{}, recovery.ErrInvalid
	}
	r := recovery.Report{ID: uuid.NewString(), SessionsUnbound: len(bundle.Payload["sessions"])}
	for _, rows := range bundle.Payload {
		r.Restored += len(rows)
	}
	for _, row := range bundle.Payload["executions"] {
		var e struct{ State string }
		if err := json.Unmarshal(row, &e); err != nil {
			return recovery.Report{}, recovery.ErrInvalid
		}
		if e.State == "active" {
			r.ExecutionsStopped++
		}
	}
	t.history = bytes.Clone(data)
	t.key, t.hash, t.report = key, hash, r
	return r, nil
}

// History returns a copy of the original evidence for owner inspection.
// It is never used as a source of active bindings or executable commands.
func (t *RestoreTarget) History(a recovery.Access) ([]byte, error) {
	owner, err := a.Owner()
	if err != nil || owner != t.owner || a.Workspace != t.workspace {
		return nil, recovery.ErrDenied
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	return bytes.Clone(t.history), nil
}
