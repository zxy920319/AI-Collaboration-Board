-- name: CreateWorkspace :exec
INSERT INTO workspaces(id) VALUES ($1);

-- name: CreateActor :one
INSERT INTO actors(workspace_id,id,role) VALUES ($1,$2,$3) RETURNING *;

-- name: GetActor :one
SELECT * FROM actors WHERE workspace_id=$1 AND id=$2;

-- name: SetDisabled :one
UPDATE actors SET disabled=$4,row_version=row_version+1
WHERE workspace_id=$1 AND id=$2 AND row_version=$3 RETURNING *;

-- name: GrantScope :exec
INSERT INTO project_grants(workspace_id,project_id,actor_id,scope) VALUES ($1,$2,$3,$4);

-- name: Scopes :many
SELECT scope FROM project_grants WHERE workspace_id=$1 AND project_id=$2 AND actor_id=$3 ORDER BY scope;

-- name: CreateProject :one
INSERT INTO projects(workspace_id,id,project_key,name,default_ticket_type)
VALUES ($1,$2,$3,$4,$5) RETURNING *;

-- name: GetProject :one
SELECT * FROM projects WHERE workspace_id=$1 AND id=$2;

-- name: RenameProject :one
UPDATE projects SET name=$4,row_version=row_version+1
WHERE workspace_id=$1 AND id=$2 AND row_version=$3 AND NOT archived RETURNING *;

-- name: CreateDocument :one
INSERT INTO documents(workspace_id,project_id,id,kind,title,body)
VALUES ($1,$2,$3,$4,$5,$6) RETURNING *;

-- name: SaveDraft :one
UPDATE documents SET title=$5,body=$6,row_version=row_version+1
WHERE workspace_id=$1 AND project_id=$2 AND id=$3 AND row_version=$4 AND NOT archived RETURNING *;

-- name: Publish :one
WITH changed AS (
    UPDATE documents AS doc SET published=coalesce(doc.published,0)+1,row_version=doc.row_version+1
    WHERE doc.workspace_id=$1 AND doc.project_id=$2 AND doc.id=$3 AND doc.row_version=$4 AND NOT doc.archived
    RETURNING workspace_id,project_id,id,published,title,replace(replace(body,E'\r\n',E'\n'),E'\r',E'\n') AS normalized
)
INSERT INTO document_revisions(workspace_id,project_id,document_id,revision,title,body,body_sha256,actor_id,change_note)
SELECT workspace_id,project_id,id,published,title,normalized,encode(sha256(convert_to(normalized,'UTF8')),'hex'),$5,$6 FROM changed
RETURNING *;

-- name: GetRevision :one
SELECT * FROM document_revisions WHERE workspace_id=$1 AND project_id=$2 AND document_id=$3 AND revision=$4;

-- name: CurrentRevision :one
SELECT r.* FROM document_revisions r JOIN documents d
ON (d.workspace_id,d.project_id,d.id,d.published)=(r.workspace_id,r.project_id,r.document_id,r.revision)
WHERE d.workspace_id=$1 AND d.project_id=$2 AND d.id=$3;

-- name: StoreSnapshot :exec
INSERT INTO context_snapshots(workspace_id,project_id,ticket_id,id,canonical_json,digest,created_at)
VALUES ($1,$2,$3,$4,$5,$6,$7)
ON CONFLICT (workspace_id,project_id,ticket_id,digest) DO NOTHING;

-- name: FindSnapshot :one
SELECT * FROM context_snapshots
WHERE workspace_id=$1 AND project_id=$2 AND ticket_id=$3 AND digest=$4;
