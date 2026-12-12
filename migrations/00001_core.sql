-- +goose Up
CREATE TABLE workspaces (
    id uuid PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE actors (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES workspaces,
    role text NOT NULL CHECK (role IN ('owner','agent')),
    disabled boolean NOT NULL DEFAULT false CHECK (role <> 'owner' OR NOT disabled),
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, id)
);
CREATE UNIQUE INDEX one_owner ON actors(workspace_id) WHERE role = 'owner';

CREATE TABLE projects (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES workspaces,
    project_key text NOT NULL CHECK (project_key ~ '^[A-Z][A-Z0-9]{1,15}$'),
    name text NOT NULL CHECK (name ~ '[^[:space:]]' AND length(name) <= 200),
    description text NOT NULL DEFAULT '',
    default_ticket_type text NOT NULL CHECK (default_ticket_type IN ('general','code')),
    archived boolean NOT NULL DEFAULT false,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, project_key),
    UNIQUE (workspace_id, id)
);

CREATE TABLE project_grants (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    scope text NOT NULL CHECK (scope IN ('read','plan:write','claim','execution:start','execution:report','execution:complete','instruction:publish','review:write')),
    PRIMARY KEY (project_id, actor_id, scope),
    FOREIGN KEY (workspace_id, project_id) REFERENCES projects(workspace_id,id),
    FOREIGN KEY (workspace_id, actor_id) REFERENCES actors(workspace_id,id)
);

CREATE TABLE documents (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('instruction','spec')),
    title text NOT NULL CHECK ((kind='instruction' AND title='') OR
        (kind='spec' AND title ~ '[^[:space:]]' AND length(title)<=200)),
    body text NOT NULL CHECK (octet_length(body) <= 1048576),
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0),
    published bigint CHECK (published > 0),
    archived boolean NOT NULL DEFAULT false,
    PRIMARY KEY (workspace_id,project_id,id),
    FOREIGN KEY (workspace_id,project_id) REFERENCES projects(workspace_id,id)
);
CREATE UNIQUE INDEX one_instruction ON documents(project_id) WHERE kind = 'instruction';

CREATE TABLE document_revisions (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    document_id uuid NOT NULL,
    revision bigint NOT NULL CHECK (revision > 0),
    title text NOT NULL,
    body text NOT NULL CHECK (body ~ '[^[:space:]]'),
    body_sha256 text NOT NULL CHECK (body_sha256 = encode(sha256(convert_to(body,'UTF8')), 'hex')),
    actor_id uuid NOT NULL,
    change_note text NOT NULL CHECK (change_note ~ '[^[:space:]]'),
    published_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id,project_id,document_id,revision),
    FOREIGN KEY (workspace_id,project_id,document_id) REFERENCES documents(workspace_id,project_id,id),
    FOREIGN KEY (workspace_id,actor_id) REFERENCES actors(workspace_id,id)
);
ALTER TABLE documents ADD CONSTRAINT published_revision
    FOREIGN KEY (workspace_id,project_id,id,published)
    REFERENCES document_revisions(workspace_id,project_id,document_id,revision)
    DEFERRABLE INITIALLY DEFERRED;

-- +goose StatementBegin
CREATE FUNCTION protect_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'historical records are immutable' USING ERRCODE = '23514';
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER immutable_revision BEFORE UPDATE OR DELETE ON document_revisions
    FOR EACH ROW EXECUTE FUNCTION protect_revision();

-- Store canonical UTF-8 verbatim. jsonb reserialization would change digests.
CREATE TABLE context_snapshots (
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    ticket_id uuid NOT NULL,
    id uuid PRIMARY KEY,
    canonical_json text NOT NULL CHECK (octet_length(canonical_json) <= 524288),
    digest text NOT NULL CHECK (digest = encode(sha256(convert_to(canonical_json,'UTF8')), 'hex')),
    created_at timestamptz NOT NULL DEFAULT now(),
    -- jsonb rejects escaped NUL even in unrelated fields. Substitute only
    -- in the ID check. Neither the stored text nor the digest is rewritten.
    CHECK ((replace(canonical_json, E'\\u0000', E'\\u0001')::jsonb #>> '{ticket,id}') IS NOT DISTINCT FROM ticket_id::text),
    UNIQUE (workspace_id,project_id,ticket_id,digest),
    FOREIGN KEY (workspace_id,project_id) REFERENCES projects(workspace_id,id)
);
CREATE TRIGGER immutable_snapshot BEFORE UPDATE OR DELETE ON context_snapshots
    FOR EACH ROW EXECUTE FUNCTION protect_revision();

-- +goose Down
DROP TABLE context_snapshots;
ALTER TABLE documents DROP CONSTRAINT published_revision;
DROP TABLE document_revisions;
DROP FUNCTION protect_revision();
DROP TABLE documents;
DROP TABLE project_grants;
DROP TABLE projects;
DROP TABLE actors;
DROP TABLE workspaces;
