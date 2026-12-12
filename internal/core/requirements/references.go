package requirements

import (
	"net/url"
	"slices"
	"strings"
	"time"
)

type ReferenceKind string

const (
	URL               ReferenceKind = "url"
	File              ReferenceKind = "file"
	Model             ReferenceKind = "model"
	Image             ReferenceKind = "image"
	Book              ReferenceKind = "book"
	ReferenceDocument ReferenceKind = "document"
)

type Reference struct {
	CheckedAt                                                  *time.Time `json:"checked_at"`
	SourceByteLength                                           *int64     `json:"source_byte_length"`
	SourceModifiedAt                                           *time.Time `json:"source_modified_at"`
	AttachmentID, DirectoryGrantID, RelativePath, Availability string
	ID                                                         string
	Kind                                                       ReferenceKind
	Title, Locator, Provenance, AccessCondition, Language      string
	TicketIDs, SpecIDs                                         []string
	Version                                                    uint64
	Archived                                                   bool
}

func (p *Project) Reference(id string) (Reference, error) {
	ref, ok := p.references[id]
	if !ok {
		return Reference{}, ErrNotFound
	}
	return cloneReference(ref), nil
}

func (p *Project) SaveReference(ref Reference, expected uint64) (Reference, error) {
	return p.saveReference(ref, expected, false)
}

// SaveLinkedReference verifies the source binding inside the same project transaction.
func (p *Project) SaveLinkedReference(ref Reference, expected uint64, verify func(projectID string, ref Reference) error) (Reference, error) {
	if verify == nil {
		return Reference{}, ErrInvalid
	}
	if err := verify(p.instructionsID, cloneReference(ref)); err != nil {
		return Reference{}, err
	}
	return p.saveReference(ref, expected, true)
}

func (p *Project) saveReference(ref Reference, expected uint64, checked bool) (Reference, error) {
	old, exists := p.references[ref.ID]
	if !exists && len(p.references) >= 10000 {
		return Reference{}, ErrInvalid
	}
	if !checked && (ref.CheckedAt != nil || ref.SourceByteLength != nil || ref.SourceModifiedAt != nil || ref.Availability != "" || ref.AttachmentID != "" || ref.DirectoryGrantID != "" || ref.RelativePath != "" || old.AttachmentID != "" || old.DirectoryGrantID != "") {
		return Reference{}, ErrInvalid
	}
	if checked {
		switch ref.Availability {
		case "available":
			if ref.DirectoryGrantID != "" {
				if ref.CheckedAt == nil || ref.SourceByteLength == nil || *ref.SourceByteLength < 0 || ref.SourceModifiedAt == nil {
					return Reference{}, ErrInvalid
				}
			} else if ref.AttachmentID == "" {
				return Reference{}, ErrInvalid
			}
		case "missing":
			if ref.DirectoryGrantID == "" || ref.CheckedAt == nil || ref.SourceByteLength != nil || ref.SourceModifiedAt != nil {
				return Reference{}, ErrInvalid
			}
		case "reference_only":
			if ref.DirectoryGrantID != "" || ref.AttachmentID != "" {
				return Reference{}, ErrInvalid
			}
		default:
			return Reference{}, ErrInvalid
		}
		if ref.DirectoryGrantID == "" && (ref.CheckedAt != nil || ref.SourceByteLength != nil || ref.SourceModifiedAt != nil) {
			return Reference{}, ErrInvalid
		}
	}
	if old.Version != expected {
		return Reference{}, ErrVersion
	}
	if old.Archived && (ref.Archived || ref.AttachmentID != old.AttachmentID || ref.DirectoryGrantID != old.DirectoryGrantID || ref.RelativePath != old.RelativePath || ref.Kind != old.Kind || ref.Title != old.Title ||
		ref.Locator != old.Locator || ref.Provenance != old.Provenance ||
		ref.AccessCondition != old.AccessCondition || ref.Language != old.Language ||
		!slices.Equal(ref.TicketIDs, old.TicketIDs) || !slices.Equal(ref.SpecIDs, old.SpecIDs)) {
		return Reference{}, ErrArchived
	}
	if ref.ID == "" || !validText(ref.Title, 200) || !validText(ref.Locator, 4000) ||
		!validText(ref.Provenance, 4000) || !validText(ref.AccessCondition, 4000) || !validText(ref.Language, 64) {
		return Reference{}, ErrInvalid
	}
	if !exists && ref.Archived {
		return Reference{}, ErrInvalid
	}
	switch ref.Kind {
	case URL:
		parsed, err := url.Parse(ref.Locator)
		if err != nil || parsed.Hostname() == "" || (parsed.Scheme != "https" && parsed.Scheme != "http") || parsed.User != nil {
			return Reference{}, ErrInvalid
		}
		query, err := url.ParseQuery(parsed.RawQuery)
		if err != nil {
			return Reference{}, ErrInvalid
		}
		for key := range query {
			if credentialParameter(key) {
				return Reference{}, ErrInvalid
			}
		}
		for _, field := range strings.FieldsFunc(parsed.EscapedFragment(), func(r rune) bool { return r == '&' || r == ';' }) {
			key, _, assigned := strings.Cut(field, "=")
			if !assigned {
				continue
			}
			if decoded, err := url.QueryUnescape(key); err == nil && credentialParameter(decoded) {
				return Reference{}, ErrInvalid
			}
		}
	case File, Model, Image, Book, ReferenceDocument:
	default:
		return Reference{}, ErrInvalid
	}
	if err := validateIDs(ref.TicketIDs, p.ticketExists); err != nil {
		return Reference{}, err
	}
	if err := validateIDs(ref.SpecIDs, func(id string) bool { return p.documents[id].Kind == Spec }); err != nil {
		return Reference{}, err
	}
	ref.Version = old.Version + 1
	p.references[ref.ID] = cloneReference(ref)
	return cloneReference(ref), nil
}

func credentialParameter(key string) bool {
	switch strings.ToLower(strings.ReplaceAll(key, "-", "_")) {
	case "token", "access_token", "auth", "api_key", "apikey", "password", "secret", "signature", "sig", "x_amz_signature":
		return true
	default:
		return false
	}
}

func validateIDs(ids []string, exists func(string) bool) error {
	seen := map[string]bool{}
	if len(ids) > 50 {
		return ErrInvalid
	}
	for _, id := range ids {
		if id == "" || seen[id] {
			return ErrInvalid
		}
		if exists == nil || !exists(id) {
			return ErrNotFound
		}
		seen[id] = true
	}
	return nil
}

type Decision struct {
	OwnerAuthored                           bool
	ID, TicketID, ActorID, Body, BodySHA256 string
	Version                                 uint64
	CreatedAt                               time.Time
}

// RecordDecision records a decision. Context binding and provider delivery
// are implemented separately so recording never triggers an external action.
func (p *Project) RecordDecision(id, ticketID, actorID, body string, at time.Time) (Decision, error) {
	return p.recordDecision(id, ticketID, actorID, body, at, false)
}

// RecordOwnerDecision is called only for an authenticated owner. Ordinary
// decisions keep their attribution but cannot authorize a retrospective.
func (p *Project) RecordOwnerDecision(id, ticketID, ownerID, body string, at time.Time) (Decision, error) {
	return p.recordDecision(id, ticketID, ownerID, body, at, true)
}

func (p *Project) recordDecision(id, ticketID, actorID, body string, at time.Time, owner bool) (Decision, error) {
	if id == "" || actorID == "" || at.IsZero() || strings.TrimSpace(body) == "" {
		return Decision{}, ErrInvalid
	}
	if p.ticketExists == nil || !p.ticketExists(ticketID) {
		return Decision{}, ErrNotFound
	}
	for _, history := range p.decisions {
		for _, decision := range history {
			if decision.ID == id {
				return Decision{}, ErrInvalid
			}
		}
	}
	history := p.decisions[ticketID]
	value := Decision{OwnerAuthored: owner, ID: id, TicketID: ticketID, ActorID: actorID, Body: body, BodySHA256: digest(body), Version: uint64(len(history)) + 1, CreatedAt: at.UTC()}
	p.decisions[ticketID] = append(history, value)
	return value, nil
}

func (p *Project) Decisions(ticketID string) []Decision {
	out := p.decisions[ticketID]
	return append([]Decision(nil), out...)
}
