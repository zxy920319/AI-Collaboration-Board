# DEV-08 evidence

Run `node experiments/dev-08/verify-ui.mjs` after `npm run build`, with native Windows/browser access. [Six actual browser/HTTP scenarios](evidence/ui-results.json) cover explicit claim/start, shared-directory rejection,20 concurrent HTTP starts with exactly one success and exact replay, actual restart retaining locks, owner split releasing directory, and390px history.

`apps/api/test/executions.test.ts`:8 business tests cover transaction and unique-active ownership, scoped session grants/sibling rejection, current context/tool gate, owner assignment, code repository/base/dirty requirements, and owner recovery without re-enabling a disabled Agent. A trigger fails the second child insert to prove full split rollback. Successful split replay returns the same children. Parent cards are non-executable. Migration13 adds executions, claims and immutable acknowledgements.

Directory identities are caller-declared project+host+workspace labels; this API reads no private file tree. Execution state does not launch/stop an external process or prove provider running. Completed-dependency commit transfer is not_run until DEV10 supplies real completion records. Clean Windows installer test remains user-skipped; this phase does not waive it.
