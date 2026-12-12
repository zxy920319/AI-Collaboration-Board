package core

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/zxy920319/witchup/internal/core/authority"
)

type testAccess struct {
	identity authority.Identity
	events   []authority.AuditEvent
	auditErr error
}

func (a *testAccess) Resolve(_ context.Context, token string) (authority.Identity, error) {
	if token != "fixture" {
		return authority.Identity{}, authority.ErrUnknownCredential
	}
	return a.identity, nil
}
func (a *testAccess) Record(_ context.Context, e authority.AuditEvent) error {
	a.events = append(a.events, e)
	return a.auditErr
}
func (*testAccess) Ping(context.Context) error { return nil }

func TestProjectUpdateFixture(t *testing.T) {
	raw, err := os.ReadFile("../../api/compat/project-update.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		InitialName string
		Scenarios   []struct {
			Name, Etag, Key, NameValue, Code, PersistedName string
			Status                                          int
			Replayed                                        bool
		}
	}
	if err = json.Unmarshal(raw, &fixture); err != nil || len(fixture.Scenarios) != 6 {
		t.Fatal("invalid fixture", err)
	}
	id := uuid.NewString()
	a := &testAccess{identity: authority.Identity{Role: authority.Agent, ActorID: "agent", SessionID: "session", WorkspaceID: "workspace", ExpiresAt: time.Now().Add(time.Hour), ProjectScopes: map[string]map[authority.Scope]bool{id: {authority.Read: true, authority.PlanWrite: true}}}}
	preview, err := NewProjectPreview("workspace", id, "PARITY", fixture.InitialName, a, a)
	if err != nil {
		t.Fatal(err)
	}
	handler := HandlerWithProjects(a, preview)
	patch := func(token, key, etag, body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodPatch, "/api/v1/projects/"+id, strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer "+token)
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("If-Match", etag)
		r.Header.Set("Idempotency-Key", key)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w
	}
	initial := "\"project-" + id + "-v1\""
	current := initial
	keys := map[string]string{"none": ""}
	var first string
	for _, s := range fixture.Scenarios {
		if _, ok := keys[s.Key]; !ok {
			keys[s.Key] = uuid.NewString()
		}
		before := preview.project.Details()
		tag := map[string]string{"initial": initial, "current": current}[s.Etag]
		body, _ := json.Marshal(map[string]string{"name": s.NameValue})
		w := patch("fixture", keys[s.Key], tag, string(body))
		var result struct {
			Error struct {
				Code, Message string
				Retryable     bool
			}
			Meta struct {
				Replayed  bool
				RequestID string `json:"request_id"`
			}
			Data json.RawMessage
		}
		if w.Code != s.Status || json.Unmarshal(w.Body.Bytes(), &result) != nil || result.Meta.RequestID == "" || result.Error.Code != s.Code || result.Error.Message != s.Code || result.Error.Retryable || result.Meta.Replayed != s.Replayed {
			t.Fatalf("%s: %d %s", s.Name, w.Code, w.Body)
		}
		after := preview.project.Details()
		if after.Name != s.PersistedName {
			t.Fatal(s.Name, after)
		}
		if s.Code != "" || s.Replayed {
			if before != after {
				t.Fatal("unexpected mutation", s.Name)
			}
		} else {
			if after.Version != before.Version+1 {
				t.Fatal(after)
			}
			current = "\"project-" + id + "-v2\""
			first = string(result.Data)
		}
		if s.Code == "" {
			var data struct {
				ID, Name, Etag, Key string
				Version             uint64 `json:"row_version"`
			}
			if json.Unmarshal(result.Data, &data) != nil || data.ID != id || data.Name != after.Name || data.Key != "PARITY" || data.Version != after.Version || data.Etag != current || w.Header().Get("ETag") != current || string(result.Data) != first {
				t.Fatal(w.Body.String())
			}
		}
	}
	retry := func(token string) int { return patch(token, keys["update"], initial, `{"name":"Revised"}`).Code }
	if retry("invalid") != 401 {
		t.Fatal("unauthenticated replay")
	}
	a.identity.SessionID = "another"
	if retry("fixture") != 412 {
		t.Fatal("cross-session replay")
	}
	a.identity.SessionID = "session"
	a.identity.ProjectScopes[id][authority.PlanWrite] = false
	if retry("fixture") != 403 {
		t.Fatal("missing grant")
	}
	a.identity.Revoked = true
	if retry("fixture") != 401 || len(a.events) != 10 || len(preview.project.History()) != 2 || preview.project.History()[1].Action != "project.updated" {
		t.Fatal("audit or revision mismatch")
	}

	a.identity.Revoked = false
	a.identity.ProjectScopes[id][authority.PlanWrite] = true
	a.auditErr = context.DeadlineExceeded
	failed := patch("fixture", keys["update"], initial, `{"name":"Revised"}`)
	var outage struct {
		Error struct {
			Code      string
			Retryable bool
		}
	}
	if failed.Code != http.StatusServiceUnavailable || json.Unmarshal(failed.Body.Bytes(), &outage) != nil || outage.Error.Code != "AUTHORITY_UNAVAILABLE" || !outage.Error.Retryable {
		t.Fatal(failed.Body.String())
	}
	a.auditErr = nil
	var group sync.WaitGroup
	key := uuid.NewString()
	for range 20 {
		group.Go(func() {
			if w := patch("fixture", key, current, `{"name":"Concurrent"}`); w.Code != 200 {
				t.Errorf("concurrent write %d", w.Code)
			}
		})
	}
	group.Wait()
	if d := preview.project.Details(); d.Version != 3 || d.Name != "Concurrent" || len(preview.project.History()) != 3 {
		t.Fatal(d)
	}
	if retry("fixture") != 200 || preview.project.Details().Name != "Concurrent" {
		t.Fatal("old replay overwrote newer data")
	}
}
