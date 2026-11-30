# Documentation map

## Read current sources first

1. Root [PRODUCT.md](../PRODUCT.md) explains the current product boundaries.
2. Root [DESIGN.md](../DESIGN.md), the [prototype README](../prototypes/collaboration-hifi/README.md), [screens](../prototypes/collaboration-hifi/SCREENS.md) and [interactions](../prototypes/collaboration-hifi/INTERACTIONS.md) describe the latest UI. Projects and nested boards use To do / In progress / Done; retrospective work remains attached to its source and indexed as documents.
3. [ADR-0006](../AI-Collaboration-Board-Docs/docs/adr/0006-scoped-retrospective-documents.md) and [ADR-0007](../AI-Collaboration-Board-Docs/docs/adr/0007-platform-project-instruction-authority.md) amend earlier retrospective and instruction-authority assumptions.
4. The [MVP source](../AI-Collaboration-Board-Docs/docs/15-collaboration-mvp.md), [UX design](superpowers/specs/2026-11-30-collaboration-workspace-ux-design.md), [architecture](../AI-Collaboration-Board-Docs/docs/06-architecture.md) and historical specification package supply the full context. Read older conflicting details as history, not as overrides of newer decisions.

The [FULL-SPEC](../AI-Collaboration-Board-Docs/FULL-SPEC.md) is a generated reading copy. Edit its source documents and run `npm run docs:build` to update it and the manifest.

## Implementation gates

The original [tickets](../AI-Collaboration-Board-Docs/docs/tickets/) and [machine-readable ticket list](../AI-Collaboration-Board-Docs/contracts/implementation-tickets.json) remain draft design material. They have not been accepted as implemented or imported as ready development issues.

- [DEV-19](../AI-Collaboration-Board-Docs/docs/tickets/dev-19.md): reconcile knowledge, decisions, retrospective sources and context semantics with current ADRs.
- [DEV-20](../AI-Collaboration-Board-Docs/docs/tickets/dev-20.md): settle identity, personal-space isolation, session claims, nested cards and dual deployment; revise the old implementation tickets and API.
- Implement authenticated persistent product behavior only after those outputs agree. The public source repository is separate from a public hosted service, which has not been deployed.

## Foundation

See the [implementation plan](superpowers/plans/2026-11-30-repository-foundation.md) and [verification record](foundation-status.md).
