package requirements_test

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/zxy920319/witchup/internal/core/requirements"
)

func TestRequirementsPublicationParity(t *testing.T) {
	b, err := os.ReadFile(filepath.Join("..", "..", "..", "api", "compat", "versioned-requirements.json"))
	must(t, err)
	var f struct{ OriginalTitle, OriginalBody, SecondTitle, SecondBody, NormalizedBody, OriginalSource, UpdatedSource string }
	must(t, json.Unmarshal(b, &f))
	p := requirements.NewProject("project", "Default instructions", func(id string) bool { return id == "ticket" })
	now := time.Unix(100, 0)
	ref, err := p.SaveReference(requirements.Reference{ID: "reference", Kind: requirements.URL, Title: "Source", Locator: f.OriginalSource, Provenance: "Owner source", AccessCondition: "Public", Language: "en", TicketIDs: []string{"ticket"}}, 0)
	must(t, err)
	doc, err := p.CreateSpec("spec", requirements.Draft{Title: f.OriginalTitle, Body: f.OriginalBody}, ref.ID, "original", "owner")
	must(t, err)
	first, err := p.Publish(doc.ID, doc.Version, "owner", "Initial requirements", now)
	must(t, err)
	if first.Number != 1 || first.Body != f.NormalizedBody || first.SourceReferenceID != ref.ID {
		t.Fatalf("invalid first revision: %+v", first)
	}
	ref.Locator = f.UpdatedSource
	ref.SpecIDs = []string{doc.ID}
	_, err = p.SaveReference(ref, ref.Version)
	must(t, err)
	doc, err = p.Document(doc.ID)
	must(t, err)
	doc, err = p.SaveDraft(doc.ID, doc.Version, requirements.Draft{Title: f.SecondTitle, Body: f.SecondBody})
	must(t, err)
	current, err := p.Current(doc.ID)
	must(t, err)
	if current != first {
		t.Fatal("draft edit replaced published context")
	}
	if _, err := p.Publish(doc.ID, doc.Version-1, "owner", "stale", now); !errors.Is(err, requirements.ErrVersion) {
		t.Fatalf("stale publish: %v", err)
	}
	second, err := p.Publish(doc.ID, doc.Version, "owner", "Update requirements", now.Add(time.Hour))
	must(t, err)
	preserved, err := p.Revision(doc.ID, 1)
	must(t, err)
	current, err = p.Current(doc.ID)
	must(t, err)
	if preserved != first || current != second || second.Number != 2 || second.Body != f.SecondBody || second.SHA256 == first.SHA256 {
		t.Fatal("publication failed to advance exactly once")
	}
	original, err := p.Original("original")
	must(t, err)
	if original.Source.Locator != f.OriginalSource || original.Draft.Body != f.OriginalBody || original.NormalizedSHA256 != first.SHA256 {
		t.Fatalf("original source changed: %+v", original)
	}
	original.Source.TicketIDs[0] = "tamper"
	original, err = p.Original("original")
	must(t, err)
	if original.Source.TicketIDs[0] != "ticket" {
		t.Fatal("caller mutated retained source")
	}

	instruction, err := p.Document(p.InstructionsID())
	must(t, err)
	instruction, err = p.SaveDraft(instruction.ID, instruction.Version, requirements.Draft{Body: f.OriginalBody})
	must(t, err)
	published, err := p.Publish(instruction.ID, instruction.Version, "owner", "Initial instructions", now)
	must(t, err)
	if published.Kind != requirements.Instructions || published.Body != f.NormalizedBody || published.Number != 1 {
		t.Fatalf("instruction: %+v", published)
	}
	instruction, err = p.Document(p.InstructionsID())
	must(t, err)
	instruction, err = p.SaveDraft(instruction.ID, instruction.Version, requirements.Draft{Body: f.SecondBody})
	must(t, err)
	newer, err := p.Publish(instruction.ID, instruction.Version, "owner", "Update instructions", now)
	must(t, err)
	old, err := p.Revision(instruction.ID, 1)
	must(t, err)
	if newer.Number != 2 || old != published {
		t.Fatal("instruction history changed")
	}
}

func TestToolManifestKeepsCredentialsOutAndRevisionsImmutable(t *testing.T) {
	p := requirements.NewProject("project", "", nil)
	now := time.Unix(100, 0)
	a := requirements.ToolRequirement{ID: "a", Kind: "skill", Name: "Sample", Version: "1.2.3", Source: "https://example.test/skill", Purpose: "Example", SHA256: strings.Repeat("a", 64)}
	b := a
	b.ID, b.Kind, b.Name = "b", "mcp", "Server"
	b.Adapters = []string{"link_only", "codex"}
	first, err := p.PublishManifest(0, []requirements.ToolRequirement{b, a}, "owner", now)
	must(t, err)
	if first.Revision != 1 || first.Entries[0].ID != "a" {
		t.Fatal("tool manifest did not normalize order")
	}
	b.Adapters[0] = "changed"
	first.Entries[0].Adapters[0] = "changed"
	b.Adapters = []string{"codex", "link_only"}
	replay, err := p.PublishManifest(1, []requirements.ToolRequirement{a, b}, "owner", now)
	must(t, err)
	if replay.Revision != 1 || replay.Entries[0].Adapters[0] != "codex" {
		t.Fatal("identical manifest should keep revision and history")
	}
	for _, source := range []string{"https://user:fixture@example.test/skill", "https://example.test/skill?token=fixture", "https://example.test/skill#fixture"} {
		changed := a
		changed.Source = source
		if _, err := p.PublishManifest(1, []requirements.ToolRequirement{changed}, "owner", now); !errors.Is(err, requirements.ErrInvalid) {
			t.Fatalf("unsafe tool source was accepted: %v", err)
		}
	}
	if p.CurrentManifest().Revision != 1 {
		t.Fatal("invalid source changed the current revision")
	}
}

func TestDecisionHistoryAndScopedReferences(t *testing.T) {
	p := requirements.NewProject("project", "", func(id string) bool { return id == "ticket" })
	now := time.Unix(100, 0)
	first, err := p.RecordDecision("first", "ticket", "owner", "Use the baseline", now)
	must(t, err)
	second, err := p.RecordDecision("second", "ticket", "owner", "Approve revision two", now)
	must(t, err)
	copy := p.Decisions("ticket")
	copy[0].Body = "tamper"
	actual := p.Decisions("ticket")
	if actual[0] != first || actual[1] != second || second.Version != 2 {
		t.Fatal("lost decision history")
	}
	ref := requirements.Reference{ID: "ref", Kind: requirements.URL, Title: "Link", Locator: "https://example.test/doc", Provenance: "Owner", Language: "en", AccessCondition: "Public", TicketIDs: []string{"different-project"}}
	if _, err := p.SaveReference(ref, 0); !errors.Is(err, requirements.ErrNotFound) {
		t.Fatalf("foreign ticket reference: %v", err)
	}
	ref.TicketIDs = nil
	ref.Locator = "https://example.test/doc?access_token=fixture"
	if _, err := p.SaveReference(ref, 0); !errors.Is(err, requirements.ErrInvalid) {
		t.Fatalf("secret-bearing reference: %v", err)
	}
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}
