# Parallel native startup implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use executing-plans inline. One independent review at the end of this continuation.

**Goal:** Reduce serial native startup latency while preserving every database, secret, origin and owner check.

**Architecture:** Prepare the app-owned browser profile and launch a blocked browser context concurrently with server startup. Until the server is ready, every browser route is denied and no pairing or native binding is exposed. Open the business page only after both preparations succeed. A failed side closes the other; recovery menus run only after both are released, and retries/recovered copies get a fresh correctly scoped browser.

**Tech stack:** Existing Node, Playwright and Windows launcher; no dependencies, migrations or UI controls.

Design decision by implementer under the user's explicit instruction to proceed autonomously: overlap independent preparation rather than relax preflight checks or cache an unverified database. The benefit is bounded by the slower server startup; 2.5 seconds is still a measurement target, not a claim. This can make a blank application-owned window appear during preflight. It must not expose any workspace contents on a failed preflight.

## Task 1: Resource lifecycle

- [ ] Add failing desktop tests proving both operations start before either completes; open waits for both.
- [ ] Add failure/retry/recovery tests proving browser closure, runtime stop, error precedence and directory separation.
- [ ] Implement optional prepare hook in startDesktopSession, leaving existing injected callers compatible.

## Task 2: Browser preparation

- [ ] Extract owned profile/context preparation from openWorkbench with default-deny routing.
- [ ] Add real browser tests for denied requests before activation, mismatched data roots and cleanup on dead runtime.
- [ ] Wire native launch to the optional hook. Keep all existing native bindings in openWorkbench after readiness.

## Task 3: Verification

- [ ] Run desktop and full repository gates.
- [ ] Measure same synthetic 100k/20k fixture, preserve serial baseline and distinguish host from reference VM.
- [ ] Independently review resource/error/security paths; fix substantive findings once. Leave the user's running local trial untouched.

Ruling: User repeatedly opted out of implementation-choice questions and authorized performance fixes. No new approval question is needed for this reversible implementation choice. Public release and changing security requirements remain outside this plan.
