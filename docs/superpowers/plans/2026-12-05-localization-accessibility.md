# DEV28 Localization and Accessibility Implementation Plan

> Required execution: executing-plans, inline, tests before production code. User explicitly opted out of repetitive planning questions. No implementation subagents; one fresh final reviewer.

**Goal:** Complete bilingual UI and persistent preference without changing original content, plus accessible core flows.
**Architecture:** Existing SQLite locale and strict preference contract; explicit static dictionaries; source-preserving render interpolation; current native draft authority unchanged.
**Tech stack:** Existing Node/SQLite/Fastify and browser modules/Playwright; no new dependencies.
**Spec:** DEV28, FR111/112, AT075/076, DESIGN.md; companion2026-12-05-localization-accessibility-design.md.
**Base:** b5dec65 on codex/dev29-direct-processing; existing authorized isolated feature branch.

## Global constraints
- Preserve task IDs, authored documents, AI output, source language and draft/command/key identity. Never translate arbitrary rendered DOM content.
- Chinese/English cover navigation/forms/errors/status/first-use/recovery; source and wire protocol remain unchanged.
- Desktop/390px/200%zoom/long CJK+English,44px core touch targets, visible focus, associated field errors, semantic feedback, reduced motion and readable photo cards.
- SF Mono locally preferred, licensed bundled DM Mono+CJK fallback; no unlicensed Apple font packaging.
- Owned temporary profiles/stores/protocol fixtures only; no real provider/model/profile/account/user-directory access; no main merge/push.

## Review Focus
- Rebootstrap/restart/recovery and two windows must not reset a committed locale or change the exact pending operation body/key.
- Text identical to an interface phrase inside a user document, AI message, title, command or unsaved field must remain byte-identical across switches.
- Stale/unknown preference mutation and expired authority must reconcile explicitly without sending other saved drafts.
- Keyboard focus must return after modal close and remain visible after refresh, long text and200%zoom, including disabled/error states.
- Dictionary coverage must include dynamically generated controls, native first-use/errors/recovery and accessibility labels; a successful homepage translation alone cannot pass.

### Task 1: Strict persisted locale and source-preserving UI foundation
**Files:** local/app.ts and local/local-preferences.ts (or focused shared projection); server.ts; desktop/runtime.mjs; web/locale.js, locale-controller.js and initial dictionaries; tests local-preferences.test.ts, locale.test.mjs; experiments/dev-28.
**Interfaces:** GET `/local/app` → LocalApp+etag; PATCH `/local/preferences` with exact `{locale:'zh-CN'|'en'}`, owner/CSRF/If-Match/idempotency → LocalAppResponse. `setLocale(locale)`, `getLocale()`, `t(key,values={})`, `formatDate(value,options={})`; dictionaries use explicit literal keys and leave substituted values untouched.
- [x] RED preference strict unknown/invalid/foreign-agent/stale/missing-header/revoked cases; same key replay and changed-input conflict; source records unchanged, SQLite reopen persistence.
- [x] RED real native rebootstrap/process restart keeps en and restored locale rather than hardcoding Chinese. New workspace default is explicitly distinguished from existing data.
- [x] RED dictionary substitution preserves mixed language, exact UI-like authored text and HTML-sensitive values; locale formatting changes labels only.
- [x] Implement shared projection/etag and existing strict route, native stored-locale handshake and pure translation foundation. Run `node --experimental-strip-types --test apps/api/test/local-preferences.test.ts`, `node --test apps/web/test/locale.test.mjs`, typecheck and full required checks. Expected: PASS; commit.

### Task 2: Project, board, context, identity, tools and reference surfaces
**Files:** web/app.js,index.html,hierarchy.js,board-view.js,card-editor.js,context.js,identities.js,tools.js,references.js,attention.js,activity.js,backgrounds.js; dictionaries/static manifest/build; experiments/dev-28/verify-ui.mjs.
**Interfaces:** Task1 locale functions/controller; existing native drafts remain the source of unsaved/pending values. Explicit language selector flushes drafts and rerenders only UI-owned text; request paths/body/key unchanged.
- [x] RED actual home/project/board/forms/status/error/long-text and background/attribution language coverage in both locales.
- [x] RED Chinese unsaved project/card/reference/tool values survive en→zh; exact pending key/body and mixed-language titles remain unchanged. Two-window committed preference refresh does not overwrite local edits.
- [x] Localize literal interface text and enum labels explicitly, add safe preference selector/reconciliation and locale-aware dates/numbers. No DOM-wide substitution. Run owned UI scenarios plus affected model/tests/build. Expected: PASS; commit.

### Task 3: Authority documents, retrospectives, candidates and execution/result flows
**Files:** web/specs.js,document-pages.js,retrospectives.js,candidates.js,executions.js,lifecycle.js,completions.js,delivery.js and dictionaries; targeted owned UI verifier.
**Interfaces:** Same locale/draft contracts; revisions, hashes, authors, evidence and user source language are immutable input values.
- [x] RED both locales for document editing/publish errors/revision views, scoped retrospectives/candidate review and execution/closure/confirmation forms.
- [x] RED source text identical to Chinese UI phrases, mixed-language original Spec/import source/AI quotation and pending result drafts remain exact through switches; no publish/send/review is triggered.
- [x] Implement labels and contextual errors/dates with explicit keys. Run affected tests, source-byte comparisons and owned UI observations. Expected: PASS; commit.

### Task 4: Conversation, saved decisions, provider approvals and recovery/native guidance
**Files:** web/conversations.js,decisions.js,recovery.js,backup.js and dictionaries; desktop native first-use/errors; controlled provider projection fixtures; experiments/dev-28.
**Interfaces:** Translate only controls and machine-status labels; original conversation text/command display/decision body/source/reply input and idempotency key remain unchanged. Passphrases remain ephemeral.
- [x] RED owned conversation/decision/approval/question/pending/unknown/retry/read-only recovery controls in both locales, including native error/startup guidance.
- [x] RED switch with unsent decision or unresolved send/reply, preserving the original body/key and preventing auto-dispatch; reload/process restart retains committed locale and pending state.
- [x] Implement literal dictionaries/status/error rendering and native guidance. Rerun owned recovery/backup/conversation scenarios with no provider call. Expected: PASS; commit.

### Task 5: Accessible keyboard/focus/error and responsive core flows
**Files:** existing page/dialog modules, index/live.css, limited semantic helpers; experiments/dev-28 keyboard/layout/accessibility evidence.
**Interfaces:** Modal lifecycle retains trigger focus; error elements have stable IDs and field associations; status uses existing live regions; preserved source/draft contracts unchanged.
- [x] RED keyboard-only create project→detail→save decision→owned approval→return, focus restoration/Escape/error association/perceptible feedback.
- [x] RED390px/desktop200%zoom, long unbreakable English/CJK,44px core targets, photo readability/attribution, reduced motion and SF Mono/DM Mono+CJK fallback without network/font downloads.
- [x] Implement focused semantics/layout fixes and actual owned accessibility-tree/keyboard observations. Manual external screen-reader/provider/install acceptance stays separately not_run. Expected: PASS; commit.

### Task 6: Complete locale coverage and phase acceptance
**Files:** explicit UI key coverage checker/allowlist, dictionaries, experiments/dev-28/README/evidence, ticket/index/progress, implementation archive.
**Interfaces:** Every implemented UI surface from Tasks2–5 has both locales and a documented source-content exclusion; no missing key silently passes.
- [x] RED coverage checker catches a missing translated dynamic/control/error/aria key without classifying authored/provider content as UI.
- [x] Run full suite/type/build/docs and complete owned bilingual/keyboard/mobile/zoom/source-preservation scenarios. Expected: PASS with explicit manual/real-environment limits.
- [ ] One fresh whole-phase review and one material RED→GREEN fix pass; archive all rulings/costs/deferred minors, then remove only this plan workspace. Update actual ticket progress; do not infer real provider/install/assistive-tech acceptance from local tests.
