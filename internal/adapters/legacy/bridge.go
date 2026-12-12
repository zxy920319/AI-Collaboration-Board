// Package legacy is an opt-in compatibility adapter for isolated M1 runs.
// Node and the locked dependencies are only required when using this adapter.
package legacy

import (
	"bytes"
	"context"
	"encoding/json"
	"os/exec"
	"path/filepath"
	"time"

	"github.com/zxy920319/witchup/internal/core/recovery"
)

// Bridge uses a trusted checkout. Input bytes go through stdin, never argv.
type Bridge struct{ Checkout string }

func (b Bridge) run(raw []byte, args ...string) ([]byte, error) {
	if !filepath.IsAbs(b.Checkout) || len(raw) > recovery.MaxBytes {
		return nil, recovery.ErrInvalid
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	script := filepath.Join(b.Checkout, "internal", "adapters", "legacy", "bridge.mjs")
	cmd := exec.CommandContext(ctx, "node", append([]string{script}, args...)...)
	cmd.Stdin = bytes.NewReader(raw)
	out, err := cmd.Output()
	if err != nil {
		return nil, recovery.ErrInvalid
	}
	return out, nil
}
func (b Bridge) Validate(raw []byte) error {
	out, err := b.run(raw, "validate")
	if err != nil || string(out) != "valid" {
		return recovery.ErrInvalid
	}
	return nil
}
func (b Bridge) Markdown(raw []byte) ([]byte, error) { return b.run(raw, "markdown") }
func (b Bridge) Decode(media string, raw []byte) (recovery.Dimensions, error) {
	out, err := b.run(raw, "image", media)
	var dims recovery.Dimensions
	if err != nil || json.Unmarshal(out, &dims) != nil {
		return dims, recovery.ErrInvalid
	}
	return dims, nil
}
