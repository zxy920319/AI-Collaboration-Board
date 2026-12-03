<!-- Historical local execution record; pre-merge no-commit constraints below were superseded by the user's explicit commit-and-merge instruction. -->

Pre-flight: Task1 captured binding is consumed by Task2 dispatch and Task3 saved decision selection; exact original snapshot, body, session, thread, grant and question hash must travel together. Task2 delivery identity/status drives Task3 recovery; unknown never enables retry.
Ruling: User explicitly opted out of repeated design/continue questions; execute local plan inline without another approval gate. No commits and no ledger cleanup while all work remains uncommitted.
Ruling: DEV24 local boundary is verified but real provider auth remains not_run; develop DEV25 local durability now and keep live-dependent acceptance separate.
Task 1: complete (commits 4843da9..4843da9, tests: node --experimental-strip-types --test apps/api/test/decisions.test.ts → ℹ duration_ms 1578.9204)
Task 2: complete (commits 4843da9..4843da9, tests: node --experimental-strip-types --test apps/api/test/provider-effects.test.ts apps/api/test/decision-delivery.test.ts apps/api/test/conversation-writes.test.ts → ℹ duration_ms 2529.8383)
Task 3: complete (commits 4843da9..4843da9, tests: npm test → ℹ duration_ms 68.451)

Task4: One fresh-context review by /root/review_decision_handback, eight material categories. No re-review. Scoped new/uncommitted files reviewed because git range remains empty; review-package cannot capture uncommitted phase.
Final: fixed unknown recovery gate — controlled actual API/browser unknown→reconcile reproduced RED in tmp/dev25-delivery-ui.log, GREEN3 in delivery-ui-results.json; original command retained separately.
Final: fixed cross-window draft overwrite — actual two-window RED then GREEN, plus pending-key survives second-window input and reload; native page lease and recoverable separate slots.
Final: fixed unreviewed thread/grant/questions/steer-turn baseline — decision-context binding digest; API RED→GREEN; explicit review required, snapshot/body unchanged.
Final: fixed late-keystroke submission capture — exact text/mode captured synchronously, later typing remains native draft; actual browser regression PASS.
Final: fixed failed-decision new-key bypass — API RED→GREEN original-key-only recovery.
Final: fixed wrong steer receipt/history turn and extra non-text matching — API RED→GREEN, complete one text input and expected turn required.
Final: fixed history polling reset — actual browser older page stable after polling; explicit latest control. First combined RED run stopped at the earlier window failure, so this individual regression is post-fix actual verification rather than a claimed independently observed RED.
Final: fixed reconcile missing/invalid idempotency before native reads — API RED→GREEN zero provider calls.
Final: Ruling: Regraded owner-only API table inconsistency as contract correctness, aligned table with implemented owner-only plan boundary — published route table is consumed by client implementers, conflicting authority text is material; no access widened.
Final: Ruling: Live provider start/steer/approval/input and process-crash reconciliation remain not_run until dedicated manual product login and actual observation; no fixture substitutes. Cost: dependent live acceptance remains open.
Final: Ruling: Clean-machine installer/release evidence remains separate user-skipped/not_run DEV21; no release waiver. Cost: cannot claim whole-product release readiness.
Final: Ruling: Test workbench credentials and user browser authentication excluded from review; only cached app auth state observed; no credentials borrowed or copied.
Final: minor (deferred): none after authority-contract consistency regrade.
Task4 verification so far: 10 actual browser UI PASS; 3 actual production UI/API/SQLite with explicit provider/scope fixtures PASS; original provider-reply UI regression PASS. Full gate pending final run.
Task 4: complete (commits 4843da9..4843da9, tests: npm run check → })

Final gate: task-done npm run check PASS, 174 API / 31 web / 3 desktop, type/build/docs125 operations PASS. Actual UI10 + controlled native-provider UI3 PASS. All work remains uncommitted; retain ledger. Live provider and clean-machine limits unchanged. Local proven outbox state is available to DEV29; do not infer live acceptance.
