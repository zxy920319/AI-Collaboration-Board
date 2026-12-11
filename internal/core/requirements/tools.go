package requirements

import (
	"cmp"
	"encoding/hex"
	"encoding/json"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode"
)

// ToolRequirement is shared metadata. Credentials belong to the client vault.
type ToolRequirement struct {
	ID, Kind, Name, Version, Source, SHA256, Purpose string
	Required                                         bool
	Adapters                                         []string
}

type Manifest struct {
	Revision        uint64
	Entries         []ToolRequirement
	SHA256, ActorID string
	PublishedAt     time.Time
}

func (p *Project) Manifest(revision uint64) (Manifest, error) {
	if revision >= uint64(len(p.manifests)) {
		return Manifest{}, ErrNotFound
	}
	value := p.manifests[revision]
	value.Entries = cloneTools(value.Entries)
	return value, nil
}

func (p *Project) CurrentManifest() Manifest {
	value, _ := p.Manifest(uint64(len(p.manifests) - 1))
	return value
}

func (p *Project) PublishManifest(expected uint64, entries []ToolRequirement, actorID string, at time.Time) (Manifest, error) {
	current := p.CurrentManifest()
	if current.Revision != expected {
		return Manifest{}, ErrVersion
	}
	if len(entries) > 100 || actorID == "" || at.IsZero() {
		return Manifest{}, ErrInvalid
	}
	entries = cloneTools(entries)
	seen := map[string]bool{}
	providers := map[[3]string]bool{}
	for i, entry := range entries {
		if entry.ID == "" || seen[entry.ID] || !validTool(entry) {
			return Manifest{}, ErrInvalid
		}
		seen[entry.ID] = true
		if entry.Adapters == nil {
			entry.Adapters = []string{"codex", "link_only"}
		}
		slices.Sort(entry.Adapters)
		entry.Adapters = slices.Compact(entry.Adapters)
		if len(entry.Adapters) == 0 {
			return Manifest{}, ErrInvalid
		}
		for _, adapter := range entry.Adapters {
			key := [3]string{entry.Kind, entry.Name, adapter}
			if (adapter != "codex" && adapter != "link_only") || providers[key] {
				return Manifest{}, ErrInvalid
			}
			providers[key] = true
		}
		entries[i] = entry
	}
	slices.SortFunc(entries, func(a, b ToolRequirement) int { return cmp.Compare(a.ID, b.ID) })
	encoded, err := json.Marshal(entries)
	if err != nil {
		return Manifest{}, err
	}
	sum := digest(string(encoded))
	if current.SHA256 == sum {
		return current, nil
	}
	manifest := Manifest{Revision: expected + 1, SHA256: sum, Entries: entries, ActorID: actorID, PublishedAt: at.UTC()}
	p.manifests = append(p.manifests, manifest)
	return p.CurrentManifest(), nil
}

func validTool(entry ToolRequirement) bool {
	if (entry.Kind != "mcp" && entry.Kind != "skill") || !validText(entry.Name, 200) || !validText(entry.Purpose, 1000) || !validText(entry.Version, 128) ||
		strings.ContainsAny(entry.Version, "|*~^<>") ||
		strings.ContainsFunc(entry.Version, func(r rune) bool { return unicode.IsSpace(r) || r == '\uFEFF' }) {
		return false
	}
	switch strings.ToLower(entry.Version) {
	case "latest", "head", "main", "master", "stable":
		return false
	}
	for _, part := range strings.Split(entry.Version, ".") {
		if strings.EqualFold(part, "x") {
			return false
		}
	}
	h, err := hex.DecodeString(entry.SHA256)
	if err != nil || len(h) != 32 || strings.ToLower(entry.SHA256) != entry.SHA256 {
		return false
	}
	parsed, err := url.Parse(entry.Source)
	if err != nil || len(entry.Source) > 2048 || parsed.RawQuery != "" || parsed.ForceQuery || parsed.Fragment != "" {
		return false
	}
	if parsed.User != nil {
		_, hasPassword := parsed.User.Password()
		if hasPassword || parsed.Scheme != "ssh" {
			return false
		}
	}
	switch parsed.Scheme {
	case "https", "http", "ssh", "git":
		return parsed.Opaque == "" && parsed.Hostname() != ""
	case "file", "npm", "pypi", "registry", "skill", "reference":
		return true
	default:
		return false
	}
}

func cloneTools(entries []ToolRequirement) []ToolRequirement {
	result := make([]ToolRequirement, len(entries))
	for i, entry := range entries {
		entry.Adapters = slices.Clone(entry.Adapters)
		result[i] = entry
	}
	return result
}
