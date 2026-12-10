# Manual real Codex CLI acceptance

This opt-in fixture installs the supplied candidate into its own `.superpowers/sdd/2026-12-09-background-codex-cli/real-client` directory. It creates only fixture projects/tickets, an isolated DPAPI Witchup profile and a separate skill directory. It reuses the installed standalone Codex login without reading or copying model credentials. It does not replace the live Witchup installation, modify real tickets or install a permission rule.

From a normal Windows terminal at the checkout root:

```powershell
node apps/desktop/acceptance/codex-cli.mjs <EXTRACTED_CANDIDATE_DIRECTORY>
```

The fixture checks the installed tray, runtime startup settings, ordinary Edge/Chrome navigation and browser closure, then exercises real Codex lifecycles in two future projects, two native sessions on a shared ticket, offline reporting and restart reconciliation, collective automatic completion, precise historical reopen and global revocation. An exact native ID must be observed; hand-written IDs and direct fixture CLI calls cannot substitute for model execution. Logs and the report stay in the ignored fixture directory and must be inspected for secrets before sharing.

Default execution grants no extra directory access and does not change policy. If the user separately approves and configures a rule for only this fixture installation's exact PowerShell `-NoProfile -File <ROOT/CLI.ps1>` prefix, `--approved-fixed-cli-rule` permits asking Codex to use that existing rule. It does not install rules or override a managed session policy. Any denial or incomplete lifecycle fails the test and keeps the evidence. Remove any temporary user-approved rule after testing; preserve user-edited rules.

A successful fixture is evidence for its listed checks only. Add `--native-dialogs` (or `-NativeDialogs` to the PowerShell runner) for actual local directory/export/backup choices. A fresh Windows sign-in, remote Git CI and live installation upgrade remain separate acceptance checks. This expanded opt-in fixture is not itself a claim that those model scenarios have passed.


`powershell -NoProfile -File apps/desktop/acceptance/run.ps1 -CandidateDirectory <PATH>` uses the candidate's bundled Node. Add `-UseApprovedFixtureRule` only after explicitly approving the displayed fixed gateway prefix; it creates a uniquely named temporary rule and removes it in `finally` only if the exact content remains unchanged. It never replaces an existing rule. A managed host can still reject the invocation; do not strip security policy or bypass it. Run from a normal terminal when that host limitation is the blocker.
