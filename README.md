# AI Collaboration Board · AI 协作工作台

A human-guided workspace for coordinating multiple external AI sessions: shared instructions, specifications, task ownership, decisions, evidence and retrospectives. The platform records collaboration; it does not call models or schedule agents.

**Status: engineering foundation and interactive design prototype.** Authentication, tenant isolation, persistent project/task APIs and production deployment are not implemented. The prototype uses memory only and is not connected to the API.

## Start locally

Requires Node.js 24 or 26, npm, and Python 3 for documentation checks.

```sh
npm ci --ignore-scripts
npm run dev
```

Open http://127.0.0.1:4173/ for the existing bilingual prototype. Use `?scene=board&lang=en` for its English demonstration board. In another terminal:

```sh
npm run dev:api
```

The API listens at http://127.0.0.1:3000. `GET /health/live` checks the process; `GET /health/ready` returns 503 until a configured PostgreSQL connection succeeds. Readiness currently checks connectivity only; no business schema exists yet.

For a local database, copy `.env.example` to `.env`, choose a local password, and update both `POSTGRES_PASSWORD` and the password in `DATABASE_URL` (URL-encode special characters). Then run:

```sh
docker compose up -d db
npm run dev:api
```

The database binds only to loopback. `docker compose down` stops it while retaining its named volume. This setup is for development; migrations, registration, backups and production deployment remain future work. The image follows PostgreSQL 17 Alpine updates and is not digest-pinned for production.

## Documentation and design

- [Documentation map and source precedence](docs/README.md)
- [Product boundaries](PRODUCT.md) and [visual design system](DESIGN.md)
- [Current MVP source](AI-Collaboration-Board-Docs/docs/15-collaboration-mvp.md)
- [Full specification reading copy](AI-Collaboration-Board-Docs/FULL-SPEC.md)
- [ADR decisions](AI-Collaboration-Board-Docs/docs/adr/) and [20 draft implementation tickets](AI-Collaboration-Board-Docs/docs/tickets/)
- [High-fidelity prototype guide](prototypes/collaboration-hifi/README.md), [screens](prototypes/collaboration-hifi/SCREENS.md), [interactions](prototypes/collaboration-hifi/INTERACTIONS.md)
- [Foundation scope and verification](docs/foundation-status.md)

Historical tickets and the 50-operation OpenAPI are preserved as reference. They explicitly require reconciliation through DEV-19/20 before implementing business behavior. Newer project decisions take precedence over older four-column and knowledge-authority descriptions.

## Layout and checks

```text
apps/api/                      TypeScript Fastify process and health checks
apps/web/                      Vite entry for the existing design prototype
packages/contracts/            Infrastructure types; future generated business contracts
AI-Collaboration-Board-Docs/   PRD, specifications, ADRs, draft tickets, contracts and tooling
docs/                          Current design decisions and foundation records
prototypes/                    Preserved high-fidelity visual reference
experiments/                   Earlier low-fidelity and local hook experiments
```

```sh
npm run check
npm run docs:build
npm run docs:check
```

`check` runs type checking, HTTP/configuration tests, builds and documentation validation. CI repeats these checks on Node 24 and 26. Production frontend work will use the documented React baseline; this initial workspace deliberately retains the original HTML/CSS/JavaScript prototype.

MIT licensed. Third-party fonts, icons and photographs retain their own licenses; see [attribution](THIRD_PARTY_NOTICES.md). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).
