// Package requirements keeps the versioned project context in one transaction
// boundary. The caller serializes mutations and resolves same-project ticket IDs.
package requirements

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode/utf16"
)

var (
	ErrNotFound        = errors.New("NOT_FOUND")
	ErrVersion         = errors.New("VERSION_MISMATCH")
	ErrInvalid         = errors.New("VALIDATION_FAILED")
	ErrArchived        = errors.New("ARCHIVED")
	ErrActiveExecution = errors.New("ACTIVE_EXECUTION")
)

type Kind string

const (
	Instructions Kind = "instruction"
	Spec         Kind = "spec"
)

type Draft struct {
	Title, Body string
}

type Revision struct {
	Number                                   uint64
	DocumentID                               string
	Kind                                     Kind
	Title, Body, SHA256, ActorID, ChangeNote string
	PublishedAt                              time.Time
	SourceReferenceID, ImportID              string
}

type Document struct {
	ID                string
	Kind              Kind
	Draft             Draft
	Version           uint64
	Archived          bool
	SourceReferenceID string
	ImportID          string
	Published         uint64
}

type Original struct {
	ID, DocumentID, ActorID  string
	Draft                    Draft
	SHA256, NormalizedSHA256 string
	Source                   Reference
}

type Project struct {
	instructionsID string
	documents      map[string]Document
	revisions      map[string][]Revision
	references     map[string]Reference
	originals      map[string]Original
	decisions      map[string][]Decision
	manifests      []Manifest
	ticketExists   func(string) bool
}

func NewProject(projectID, defaults string, ticketExists func(string) bool) *Project {
	return &Project{
		instructionsID: projectID,
		documents:      map[string]Document{projectID: {ID: projectID, Kind: Instructions, Draft: Draft{Body: defaults}, Version: 1}},
		revisions:      make(map[string][]Revision),
		references:     make(map[string]Reference),
		originals:      make(map[string]Original),
		decisions:      make(map[string][]Decision),
		manifests:      []Manifest{{SHA256: digest("[]"), Entries: []ToolRequirement{}}},
		ticketExists:   ticketExists,
	}
}

func (p *Project) InstructionsID() string { return p.instructionsID }

func (p *Project) CreateSpec(id string, draft Draft, sourceID, importID, actorID string) (Document, error) {
	if id == "" || !validDraft(Spec, draft) {
		return Document{}, ErrInvalid
	}
	if _, exists := p.documents[id]; exists {
		return Document{}, ErrInvalid
	}
	var source Reference
	if sourceID != "" {
		var err error
		source, err = p.Reference(sourceID)
		if err != nil {
			return Document{}, err
		}
		if source.Archived {
			return Document{}, ErrArchived
		}
	}
	if importID != "" {
		if actorID == "" {
			return Document{}, ErrInvalid
		}
		if _, exists := p.originals[importID]; exists {
			return Document{}, ErrInvalid
		}
		p.originals[importID] = Original{
			ID: importID, DocumentID: id, ActorID: actorID, Draft: draft,
			SHA256: digest(draft.Body), NormalizedSHA256: digest(normalized(draft.Body)), Source: source,
		}
	}
	value := Document{ID: id, Kind: Spec, Draft: draft, Version: 1, SourceReferenceID: sourceID, ImportID: importID}
	p.documents[id] = value
	return value, nil
}

func (p *Project) Document(id string) (Document, error) {
	value, ok := p.documents[id]
	if !ok {
		return Document{}, ErrNotFound
	}
	return value, nil
}

func (p *Project) Original(id string) (Original, error) {
	value, ok := p.originals[id]
	if !ok {
		return Original{}, ErrNotFound
	}
	value.Source = cloneReference(value.Source)
	return value, nil
}

func (p *Project) SaveDraft(id string, expected uint64, draft Draft) (Document, error) {
	doc, err := p.match(id, expected)
	if err != nil {
		return Document{}, err
	}
	if doc.Archived {
		return Document{}, ErrArchived
	}
	if !validDraft(doc.Kind, draft) {
		return Document{}, ErrInvalid
	}
	doc.Draft = draft
	doc.Version++
	p.documents[id] = doc
	return doc, nil
}

// ArchiveSpec checks same-project ticket links before archiving. The lookup must
// run in the same transaction and return true for links from any ticket other
// than done or cancelled. Restoring a Spec does not require the lookup.
func (p *Project) ArchiveSpec(id string, expected uint64, archived bool, hasUnfinishedTicket func(specID string) bool) (Document, error) {
	doc, err := p.match(id, expected)
	if err != nil {
		return Document{}, err
	}
	if doc.Kind != Spec {
		return Document{}, ErrInvalid
	}
	if archived {
		if doc.Archived {
			return Document{}, ErrArchived
		}
		if hasUnfinishedTicket == nil {
			return Document{}, ErrInvalid
		}
		if hasUnfinishedTicket(id) {
			return Document{}, ErrActiveExecution
		}
	}
	doc.Archived = archived
	doc.Version++
	p.documents[id] = doc
	return doc, nil
}

func (p *Project) Publish(id string, expected uint64, actorID, note string, at time.Time) (Revision, error) {
	doc, err := p.match(id, expected)
	if err != nil {
		return Revision{}, err
	}
	if doc.Archived {
		return Revision{}, ErrArchived
	}
	if actorID == "" || at.IsZero() || strings.TrimSpace(note) == "" || strings.TrimSpace(doc.Draft.Body) == "" {
		return Revision{}, ErrInvalid
	}
	body := normalized(doc.Draft.Body)
	revision := Revision{
		Number: doc.Published + 1, DocumentID: id, Kind: doc.Kind,
		Title: doc.Draft.Title, Body: body, SHA256: digest(body), ActorID: actorID, ChangeNote: note, PublishedAt: at.UTC(),
		SourceReferenceID: doc.SourceReferenceID, ImportID: doc.ImportID,
	}
	p.revisions[id] = append(p.revisions[id], revision)
	doc.Published = revision.Number
	doc.Version++
	p.documents[id] = doc
	return revision, nil
}

func (p *Project) Current(id string) (Revision, error) {
	doc, err := p.Document(id)
	if err != nil {
		return Revision{}, err
	}
	return p.Revision(id, doc.Published)
}

func (p *Project) Revision(id string, no uint64) (Revision, error) {
	all := p.revisions[id]
	if no == 0 || no > uint64(len(all)) {
		return Revision{}, ErrNotFound
	}
	return all[no-1], nil
}

func (p *Project) match(id string, expected uint64) (Document, error) {
	doc, err := p.Document(id)
	if err != nil {
		return Document{}, err
	}
	if doc.Version != expected {
		return Document{}, ErrVersion
	}
	return doc, nil
}

func normalized(s string) string { return strings.NewReplacer("\r\n", "\n", "\r", "\n").Replace(s) }
func digest(s string) string     { h := sha256.Sum256([]byte(s)); return hex.EncodeToString(h[:]) }
func validDraft(kind Kind, d Draft) bool {
	if len(d.Body) > 1024*1024 {
		return false
	}
	if kind == Instructions {
		return d.Title == ""
	}
	return validText(d.Title, 200)
}
func validText(s string, n int) bool {
	return strings.TrimSpace(s) != "" && len(utf16.Encode([]rune(s))) <= n
}

func cloneReference(r Reference) Reference {
	if r.CheckedAt != nil {
		v := *r.CheckedAt
		r.CheckedAt = &v
	}
	if r.SourceByteLength != nil {
		v := *r.SourceByteLength
		r.SourceByteLength = &v
	}
	if r.SourceModifiedAt != nil {
		v := *r.SourceModifiedAt
		r.SourceModifiedAt = &v
	}
	r.TicketIDs = slices.Clone(r.TicketIDs)
	r.SpecIDs = slices.Clone(r.SpecIDs)
	return r
}
