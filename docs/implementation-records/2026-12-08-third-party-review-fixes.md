# Third-party review fixes

The shared skill requires an explicit per-conversation WITCHUP_PROFILE and supports DSH and Antigravity in the same workspace. Identity preflight retries 429 using Retry-After. External ticket/session selections no longer default to another Codex session. Windows distribution includes the CLI, installer, template and guide. DPAPI and bridge checks use the system PowerShell path. Windows canonical paths use native realpath.

Final npm run check passed with API 423, Web 148, desktop 39 and CLI 20 tests (630 total), plus types/build/documentation contract audit. Packaged Windows Node ran the public CLI against a real temporary API: four context/general/code/lifecycle/revocation tests passed. Packaged installer verified all three clients and shared-workspace coexistence. Test API and CLI used the same bundled Node executable with isolated data under the distribution directory; mixed host/bundled executables encountered local access restrictions and were not treated as passing evidence. Claude real-client acceptance remains explicitly waived by the user.

Committed acceptance artifacts retain assertion summaries, with transcripts, request logs, local user paths and fixture identities removed. Future diagnostic logs are temporary. Earlier local feature commits contained transcripts, so submission uses a clean squashed branch based on main to keep those records out of remote history. The existing local feature branch is retained for traceability. The running board was not restarted.

Board write initially returned 403 while read access remained available. Platform execution was not recorded as started during this local recovery. Pending board synchronization must be reported honestly if planning access remains unavailable.
