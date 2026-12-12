-- +goose Up
CREATE TABLE collaboration_sessions (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    id uuid NOT NULL,
    actor_id uuid NOT NULL,
    device_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    native_id text NOT NULL CHECK (btrim(native_id) <> ''),
    started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    ended_at timestamptz CHECK (ended_at >= started_at),
    PRIMARY KEY (workspace_id,project_id,id),
    UNIQUE (workspace_id,project_id,actor_id,device_id,profile_id,native_id),
    FOREIGN KEY (workspace_id,project_id) REFERENCES projects(workspace_id,id),
    FOREIGN KEY (workspace_id,actor_id) REFERENCES actors(workspace_id,id)
);

-- Ownership is independent of board state. A claim alone never starts work.
CREATE TABLE ticket_work (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    id uuid NOT NULL,
    session_id uuid,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0),
    assignment_epoch bigint NOT NULL DEFAULT 0 CHECK (assignment_epoch >= 0),
    state text NOT NULL DEFAULT 'todo' CHECK (state IN ('todo','in_progress','done','blocked','cancelled','backlog')),
    PRIMARY KEY (workspace_id,project_id,id),
    FOREIGN KEY (workspace_id,project_id) REFERENCES projects(workspace_id,id),
    FOREIGN KEY (workspace_id,project_id,session_id) REFERENCES collaboration_sessions
);

CREATE INDEX work_by_session ON ticket_work(workspace_id,project_id,session_id) WHERE session_id IS NOT NULL;

ALTER TABLE context_snapshots ADD CONSTRAINT snapshot_binding UNIQUE (workspace_id,project_id,ticket_id,id);

CREATE TABLE executions (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    id uuid NOT NULL,
    ticket_id uuid NOT NULL,
    session_id uuid NOT NULL,
    assignment_epoch bigint NOT NULL CHECK (assignment_epoch > 0),
    snapshot_id uuid NOT NULL,
    workspace_report json NOT NULL CHECK (json_typeof(workspace_report)='object'),
    started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    ended_at timestamptz CHECK (ended_at >= started_at),
    state text NOT NULL DEFAULT 'active' CHECK (state IN ('active','handed_off','stopped','completed')),
    CHECK ((state='active') = (ended_at IS NULL)),
    PRIMARY KEY (workspace_id,project_id,id),
    FOREIGN KEY (workspace_id,project_id,ticket_id) REFERENCES ticket_work,
    FOREIGN KEY (workspace_id,project_id,session_id) REFERENCES collaboration_sessions,
    FOREIGN KEY (workspace_id,project_id,ticket_id,snapshot_id) REFERENCES context_snapshots(workspace_id,project_id,ticket_id,id)
);
CREATE UNIQUE INDEX one_active_participation ON executions(workspace_id,project_id,ticket_id,session_id)
    WHERE state='active';

-- Mutable rows may close once. Prevent rewriting their provenance or
-- reopening a historical execution by changing its terminal state.
-- +goose StatementBegin
CREATE FUNCTION protect_work_binding() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='DELETE' OR OLD.ended_at IS NOT NULL OR NEW.ended_at IS NULL THEN
        RAISE EXCEPTION 'invalid lifecycle transition' USING ERRCODE='23514';
    END IF;
    IF TG_TABLE_NAME='executions' THEN
        IF (OLD.workspace_id,OLD.project_id,OLD.id,OLD.ticket_id,OLD.session_id,OLD.snapshot_id,
            OLD.assignment_epoch,OLD.workspace_report::text,OLD.started_at) IS DISTINCT FROM
           (NEW.workspace_id,NEW.project_id,NEW.id,NEW.ticket_id,NEW.session_id,NEW.snapshot_id,
            NEW.assignment_epoch,NEW.workspace_report::text,NEW.started_at) THEN
            RAISE EXCEPTION 'execution binding changed' USING ERRCODE='23514';
        END IF;
    ELSIF (OLD.workspace_id,OLD.project_id,OLD.id,OLD.actor_id,OLD.device_id,OLD.profile_id,OLD.native_id,OLD.started_at)
       IS DISTINCT FROM (NEW.workspace_id,NEW.project_id,NEW.id,NEW.actor_id,NEW.device_id,NEW.profile_id,NEW.native_id,NEW.started_at) THEN
        RAISE EXCEPTION 'session binding changed' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER protect_execution BEFORE UPDATE OR DELETE ON executions
    FOR EACH ROW EXECUTE FUNCTION protect_work_binding();
CREATE TRIGGER protect_session BEFORE UPDATE OR DELETE ON collaboration_sessions
    FOR EACH ROW EXECUTE FUNCTION protect_work_binding();

CREATE TABLE execution_results (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    id uuid NOT NULL,
    execution_id uuid NOT NULL,
    payload json NOT NULL CHECK (json_typeof(payload)='object'),
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,project_id,id),
    UNIQUE (workspace_id,project_id,execution_id),
    FOREIGN KEY (workspace_id,project_id,execution_id) REFERENCES executions
);

-- A merge receipt can predate submission. Bind it to the execution.
CREATE TABLE receipts (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    id uuid NOT NULL,
    execution_id uuid NOT NULL,
    kind text NOT NULL CHECK (btrim(kind)<>''),
    evidence json NOT NULL CHECK (json_typeof(evidence)='object'),
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,project_id,id),
    FOREIGN KEY (workspace_id,project_id,execution_id) REFERENCES executions
);

CREATE INDEX receipts_by_execution ON receipts(workspace_id,project_id,execution_id,recorded_at,id);

CREATE TABLE retrospectives (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    id uuid NOT NULL,
    revision bigint NOT NULL CHECK (revision>0),
    actor_id uuid NOT NULL,
    report json NOT NULL CHECK (json_typeof(report)='object'),
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,project_id,id,revision),
    FOREIGN KEY (workspace_id,project_id) REFERENCES projects(workspace_id,id),
    FOREIGN KEY (workspace_id,actor_id) REFERENCES actors(workspace_id,id)
);

CREATE TABLE attachments (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    id uuid NOT NULL,
    actor_id uuid NOT NULL,
    filename text NOT NULL CHECK (btrim(filename)<>''),
    media_type text NOT NULL CHECK (btrim(media_type)<>''),
    byte_count bigint NOT NULL CHECK (byte_count>=0),
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,project_id,id),
    FOREIGN KEY (workspace_id,project_id) REFERENCES projects(workspace_id,id),
    FOREIGN KEY (workspace_id,actor_id) REFERENCES actors(workspace_id,id)
);

-- Serialize the per-project cursor until commit. A later event can never
-- become visible before an earlier event on the same project.
CREATE TABLE audit_heads (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    position bigint NOT NULL,
    PRIMARY KEY (workspace_id,project_id),
    FOREIGN KEY (workspace_id,project_id) REFERENCES projects(workspace_id,id)
);
CREATE TABLE audit_events (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    position bigint NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    subject_id uuid NOT NULL,
    actor_id uuid,
    session_id uuid,
    action text NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,project_id,position),
    FOREIGN KEY (workspace_id,project_id) REFERENCES projects(workspace_id,id),
    FOREIGN KEY (workspace_id,actor_id) REFERENCES actors(workspace_id,id),
    FOREIGN KEY (workspace_id,project_id,session_id) REFERENCES collaboration_sessions
);

-- +goose StatementBegin
CREATE FUNCTION record_work_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    cursor_value bigint;
    acting_session uuid;
    actor uuid;
    event_name text := TG_ARGV[0];
BEGIN
    IF TG_TABLE_NAME='collaboration_sessions' THEN
        acting_session := NEW.id;
    ELSIF TG_TABLE_NAME IN ('ticket_work','executions') THEN
        acting_session := NEW.session_id;
        IF TG_OP='UPDATE' AND acting_session IS NULL THEN
            acting_session := OLD.session_id;
        END IF;
    ELSIF TG_TABLE_NAME IN ('execution_results','receipts') THEN
        SELECT session_id INTO STRICT acting_session FROM executions
          WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND id=NEW.execution_id;
    ELSE
        actor := NEW.actor_id;
    END IF;
    IF acting_session IS NOT NULL THEN
        SELECT actor_id INTO STRICT actor FROM collaboration_sessions
          WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND id=acting_session;
    END IF;
    IF TG_OP='UPDATE' THEN
        event_name := TG_ARGV[1];
        IF TG_TABLE_NAME='executions' THEN
            event_name := 'execution.' || NEW.state;
        END IF;
        IF TG_TABLE_NAME='ticket_work' THEN
            IF OLD.session_id IS DISTINCT FROM NEW.session_id THEN
                event_name := CASE WHEN NEW.session_id IS NULL THEN 'ticket.released' ELSE 'ticket.claimed' END;
            END IF;
        END IF;
    END IF;
    INSERT INTO audit_heads VALUES (NEW.workspace_id,NEW.project_id,1)
      ON CONFLICT (workspace_id,project_id) DO UPDATE SET position=audit_heads.position+1
      RETURNING position INTO cursor_value;
    INSERT INTO audit_events(workspace_id,project_id,position,subject_id,actor_id,session_id,action)
      VALUES (NEW.workspace_id,NEW.project_id,cursor_value,NEW.id,actor,acting_session,event_name);
    RETURN NEW;
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER session_event AFTER INSERT OR UPDATE ON collaboration_sessions
    FOR EACH ROW EXECUTE FUNCTION record_work_event('session.started','session.ended');
-- Preserve ownership history until an explicit audited deletion exists.
CREATE TRIGGER protect_ticket_work BEFORE DELETE ON ticket_work
    FOR EACH ROW EXECUTE FUNCTION protect_revision();
CREATE TRIGGER ticket_event AFTER INSERT OR UPDATE ON ticket_work
    FOR EACH ROW EXECUTE FUNCTION record_work_event('ticket.registered','ticket.changed');
CREATE TRIGGER execution_event AFTER INSERT OR UPDATE ON executions
    FOR EACH ROW EXECUTE FUNCTION record_work_event('execution.started','execution.ended');
CREATE TRIGGER result_event AFTER INSERT ON execution_results
    FOR EACH ROW EXECUTE FUNCTION record_work_event('result.submitted');
CREATE TRIGGER receipt_event AFTER INSERT ON receipts
    FOR EACH ROW EXECUTE FUNCTION record_work_event('receipt.recorded');
CREATE TRIGGER retro_event AFTER INSERT ON retrospectives
    FOR EACH ROW EXECUTE FUNCTION record_work_event('retrospective.recorded');
CREATE TRIGGER attachment_event AFTER INSERT ON attachments
    FOR EACH ROW EXECUTE FUNCTION record_work_event('attachment.recorded');

CREATE TRIGGER immutable_execution_results BEFORE UPDATE OR DELETE ON execution_results
    FOR EACH ROW EXECUTE FUNCTION protect_revision();
CREATE TRIGGER immutable_receipts BEFORE UPDATE OR DELETE ON receipts
    FOR EACH ROW EXECUTE FUNCTION protect_revision();
CREATE TRIGGER immutable_retrospectives BEFORE UPDATE OR DELETE ON retrospectives
    FOR EACH ROW EXECUTE FUNCTION protect_revision();
CREATE TRIGGER immutable_attachments BEFORE UPDATE OR DELETE ON attachments
    FOR EACH ROW EXECUTE FUNCTION protect_revision();
CREATE TRIGGER immutable_audit_events BEFORE UPDATE OR DELETE ON audit_events
    FOR EACH ROW EXECUTE FUNCTION protect_revision();

-- +goose Down
DROP TABLE audit_events, audit_heads, attachments, retrospectives, receipts, execution_results, executions, ticket_work, collaboration_sessions;
DROP FUNCTION record_work_event();
DROP FUNCTION protect_work_binding();
ALTER TABLE context_snapshots DROP CONSTRAINT snapshot_binding;
