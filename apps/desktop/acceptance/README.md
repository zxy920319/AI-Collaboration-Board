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

Codex 0.167 headless exec forces approval=never unless the fully resolved reviewer is AutoReview. The proposed approved-rule opt-in therefore uses `--approve-for-me` (also requiring `--approve-model-review` or `-ApproveModelReview`), preserving workspace-write and all rules. This delegates requested tool approvals to automatic review; it is broader than trusting one fixed gateway and requires separate explicit operator approval. Do not execute this opt-in merely because a gateway rule was approved. After separate explicit operator approval, a real run completed two projects, two native sessions and offline delivery; a subsequent PROFILE_BUSY failure was reproduced and corrected; the b42e627 resumed model completed collective acceptance. Its historical writer-lock check remains a separate failure.

The local CLI rejects combining `--approve-for-me` with `--sandbox`; the approved run retains an explicit `-c sandbox_mode="workspace-write"` instead. Neither the fixture nor the runner removes inherited security-policy environment variables.

`-ResumeFixture` continues the preserved `report-before-profile-fix.json` checkpoint after an owned fixture failure. It validates existing ticket/session IDs and receipts before the resumed model writes, keeps previous-version evidence separately labelled, and verifies upgrade, collective completion, native reopen/release and revocation without reconnecting. This is not a claim that earlier checks ran on the new binary.

For the remaining human native-dialog checks only, run `node apps/desktop/acceptance/native-dialogs.mjs` after the model fixture stops. It opens four actual choosers using the existing isolated installation: select the printed fixture workspace, choose any export location, choose a new encrypted backup location, then open that same backup. The driver observes the actual native chooser results privately and verifies those files, without assuming default filenames or exposing full paths to browser responses. It does not rerun or authorize a model; results are in the private `native-dialog-report.json`.

`-FinishAfterCompletion` runs only the remaining real own-participation release and global revocation after validating the exact shared fixture is already completed. Its separate `release-revoke-report.json` keeps historical writer-lock failure and human checks as limitations; success does not waive or pass them.

The public DirectoryGrant response intentionally contains no canonical filesystem path. The owned manual fixture validates the returned grant ID against its own read-only SQLite store. After the reported first-step DTO error, `--reuse-selected-directory` rechecks the already user-selected grant from the private checkpoint and continues with only export/backup/restore; missing, revoked, read-only or different-directory grants fail. It does not expose private paths through the public API or create another grant.

`--reuse-selected-export` revalidates the private checkpoint of an export actually saved through the native dialog, including the fixture workspace and every collection hash. It does not substitute a synthetic export or skip backup/restore dialogs. Cancelled or different backup selections fail explicitly.
