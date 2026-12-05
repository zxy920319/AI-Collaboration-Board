# DEV28 bilingual interface and accessible core work

User instruction: continue remaining work without repeated planning questions. Use the existing authorized feature branch; implementation remains inline with one fresh whole-phase reviewer and one material fix pass. DEV16 local artifact accepted at4c0f834, archived atb5dec65. No main merge/push. Real provider/installer/clean-machine gates stay separate.

## Outcome

The owner can switch Chinese/English across navigation, forms, errors, statuses, first-use and recovery, preserving IDs, authored documents, AI output, source language, unsaved values and original pending command bodies/keys. Core keyboard actions have visible focus, associated errors and perceptible feedback. Desktop/390px/200%zoom, long CJK/English, reduced motion and44px primary targets retain usable actions and readable cards.

## Existing facts

`local_identity.locale` already persists en/zh-CN. The strict canonical PATCH `/local/preferences` request/LocalAppResponse already exists among137operations but is unimplemented. Native bootstrap currently hardcodes zh-CN and overwrites the stored locale. Existing native draft keys/body/key identities must remain stable. Most UI copy is static Chinese in explicit HTML templates or text assignments. User text and AI output share those pages, so global DOM translation/replacement is unsafe.

## Approach

- Reuse existing strict preference contract with owner/CSRF/If-Match/idempotency and transaction-bound revocation checks. Share LocalApp data+etag projection with GET. Do not add a database migration or mutate frozen SQL. Native listener reports the stored locale privately; bootstrap uses that locale rather than resetting it. Only a genuinely new server workspace receives the current product default zh-CN.
- Explicit local dictionaries and static interpolation functions translate interface-owned text only. `t(key,values)` substitutes values without translating them; HTML templates continue escaping user values. Compile-time/source coverage tracks literal UI keys and deliberately excludes authored/provider content and machine protocol text. Missing keys cannot silently become an English-complete claim. No network translation, external dependency or global text-node observer.
- `locale.js` owns the current supported locale and Intl date/number formatting; `locale-controller.js` owns explicit preference mutations and native/window refresh. A switch flushes existing draft persistence before rendering, preserves the exact pending operation/key, and does not send any existing operation. Unknown preference response is reconciled with GET/retry of the original request, never a new command key. Other open pages adopt committed locale when safely refreshing, while retaining in-progress form values.
- Keep the approved porcelain/photo/mono design. Use local SF Mono when available, bundled licensed DM Mono then CJK fallback; no Apple-font distribution. Improve semantics, focus return and field-error links within existing components, rather than redesigning them. Keyboard/screen-reader interpretation is verified with actual owned browser accessibility/keyboard observations; no manual assistive-tech pass is invented.

## Boundaries

Domain IDs, enum wire values, request paths, hashes, source records and provider command text stay stable. User-facing labels for those enums may change. Existing background attribution and reduced-motion behavior are retained. Windows native error messages/first-use labels are part of the interface, not portable source content. Real provider approval acceptance and real installation remain independent gates; owned protocol fixtures exercise the UI without accounts or model calls.
