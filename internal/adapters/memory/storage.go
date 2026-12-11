// Package memory provides an isolated storage fixture for the headless Core.
package memory

import (
	"context"
	"errors"
	"sync"
)

// Storage models the readiness of process-local fixture data.
// Its zero value is ready and contains no data from the installed application.
type Storage struct {
	mu  sync.RWMutex
	err error
}

func (s *Storage) Ping(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.err
}

// Close marks the fixture unavailable.
func (s *Storage) Close() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.err = errors.New("fixture storage closed")
}
