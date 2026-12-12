// Package private stores native owner drafts in a trusted, private profile directory.
package private

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"sync"

	"github.com/zxy920319/witchup/internal/core/recovery"
)

// DraftFile has a single writer per profile. Directory is server configuration.
type DraftFile struct {
	Directory string
	mu        sync.Mutex
}

func (d *DraftFile) load(a recovery.Access) (map[string]string, error) {
	if _, err := a.Owner(); err != nil {
		return nil, err
	}
	name := filepath.Join(d.Directory, "drafts.json")
	info, err := os.Lstat(name)
	if errors.Is(err, os.ErrNotExist) {
		return map[string]string{}, nil
	}
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() || info.Size() > recovery.DraftLimit {
		return nil, recovery.ErrInvalid
	}
	f, err := os.Open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	opened, err := f.Stat()
	if err != nil || !os.SameFile(info, opened) {
		return nil, recovery.ErrInvalid
	}
	raw, err := io.ReadAll(io.LimitReader(f, recovery.DraftLimit+1))
	if err != nil {
		return nil, err
	}
	return recovery.RestoreDrafts(a, raw)
}

func (d *DraftFile) Load(a recovery.Access) (map[string]string, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.load(a)
}

// Set deletes on nil. Never replace a corrupt or differently owned file.
func (d *DraftFile) Set(a recovery.Access, key string, value *string) error {
	d.mu.Lock()
	defer d.mu.Unlock()
	if !recovery.ValidDraftKey(key) {
		return recovery.ErrInvalid
	}
	owner, err := a.Owner()
	if err != nil {
		return err
	}
	entries, err := d.load(a)
	if err != nil {
		return err
	}
	if value == nil {
		delete(entries, key)
	} else {
		entries[key] = *value
	}
	raw, err := recovery.EncodeDrafts(a, entries)
	if err != nil {
		return err
	}
	f, err := os.CreateTemp(d.Directory, "draft-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if _, err = f.Write(raw); err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	current, err := a.Owner()
	if err != nil || current != owner {
		return recovery.ErrDenied
	}
	return os.Rename(f.Name(), filepath.Join(d.Directory, "drafts.json"))
}
