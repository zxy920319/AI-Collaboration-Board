# Repository foundation implementation plan

**Goal:** Publish the existing project documentation and reviewed prototypes under the owner's public GitHub account, and establish a runnable engineering foundation.

**Architecture:** npm workspaces with a TypeScript Fastify API, a Vite-served existing prototype, and a shared contracts package. PostgreSQL remains the persistence baseline. This increment creates no business tables or public business endpoints before DEV-19/20 settle current contracts. React is the planned production UI; the existing prototype remains a design reference rather than being presented as a React implementation.

**Tech stack:** Node.js 24/26, TypeScript, Fastify 5, Vite 8, PostgreSQL 17, Python 3 for existing document tooling.

## Global constraints

- Preserve existing documentation, design decisions, tickets, prototypes and asset attribution.
- Current PRODUCT.md, DESIGN.md, high-fidelity delivery notes and ADR-0006/0007 supersede conflicting historical four-column requirements.
- Do not mark draft DEV tickets ready, or treat old OpenAPI as implemented.
- Publish as MIT under zxy920319, excluding credentials, local hooks, browser profiles, telemetry and generated caches.

## Task 1: Repository and document entry points

Create root README, LICENSE, THIRD_PARTY_NOTICES, CONTRIBUTING, .gitignore and .editorconfig. Add docs/README.md to explain source precedence and next implementation gates. Rebuild the existing documentation manifest with its original build tool; validate all original document links and counts. Keep all source documents at their original paths.

## Task 2: Runnable application boundary

Create root package.json, tsconfig.base.json, apps/api, apps/web and packages/contracts. Expose only GET /health/live and GET /health/ready. Readiness returns 503 when persistence is not configured or unavailable; responses never include connection strings. Bind to loopback by default. Serve the existing prototype using Vite, without rewriting its UI.

Tests in apps/api/test/app.test.ts must demonstrate liveness, unavailable readiness, successful readiness, failed database probe, and no registered business endpoints. Run the tests before implementation to observe failure, then implement buildApp({checkDatabase}) and run them again. Add configuration tests rejecting invalid ports and non-PostgreSQL database URLs.

## Task 3: Development environment and CI

Create .env.example with placeholders, compose.yaml for a loopback-only development PostgreSQL database, and .github/workflows/ci.yml. CI runs clean dependency installation, type checking, HTTP tests, application builds and documentation validation on Node 24 and 26. Document the database's development-only status and missing production migrations.

## Task 4: Verify and publish

Run npm check, docs validation, dependency audit, compose configuration validation, and review the exact Git staging inventory for private files. Commit and push main to the new public repository. Verify remote HEAD and workflow results. Record actual verification and unimplemented areas in docs/foundation-status.md.

## Review focus

- Missing database configuration must not report readiness.
- Database errors must not leak a connection string.
- Application startup must reject invalid configuration.
- Existing prototype and old API must not be mistaken for a deployed product.
- Local lifecycle logs and browser state must never enter the public commit.
