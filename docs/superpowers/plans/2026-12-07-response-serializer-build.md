# Precompiled response serializers

**WITHDRAWN / ARCHIVED:** Measured191 cache hits still took1419.9ms versus635.2ms live compilation. Product wiring, generator, generated artifacts and direct dependency were removed. The user froze the whole project's scope: no further optimization variations or feature work under this plan. Logs remain negative experimental evidence only; unchecked steps below are historical, not active instructions.

User scope: continue measured startup performance work; preserve all validation and source/credential boundaries.

Actual isolated compiler profile on the unchanged100000-ticket fixture: validator factory92.1ms +328 validators182.1ms;191 response serializers635.2ms of997.0ms listen preparation. See experiments/dev-32/evidence/independent-closeout/cold-compiler-profile.log. The preceding streamed graph projection reduced matched validation-only samples by about6%; its full startup sample5228ms does not establish an overall latency win.

Architecture: use the already pinned fast-json-stringify standalone generator at build time. Runtime may restore a response serializer only when the complete external-schema set, route schema/identity, serializer options and compiler/runtime versions match its build fingerprint. A missing, stale or invalid generated artifact falls back to the existing current-schema compiler. Do not alter request validation or JSON schema strictness. No user-provided schema/code is compiled or cached through HTTP. Generated CommonJS functions are application distribution files, never files from the business data directory.

1. TDD a cache/factory against meaningful response filtering: exact current schemas preserve escaping/required semantics; same-ID schema changes cannot expose formerly allowed secrets; route/options/version/cache-corruption misses use current compiler.
2. Add generator and build invocation, with no new dependencies. Store generated artifacts only under API dist; share a deterministic schema/compiler fingerprint between generator and runtime. Exercise actual generated functions, not fake serialization stubs.
3. Profile real generated factory versus live compiler and full startup on the retained isolated fixture, preserving source and metric identities. No2500ms or reference-VM claim without evidence.
4. Run full gate and one fresh focused review required by executing-plans/requesting-code-review, resolve actual defects, then freeze once and build/install the candidate without replacing the user's trial.

Source reviewed directly: installed node_modules/@fastify/fast-json-stringify-compiler/README.md and standalone.js. Its read mode otherwise ignores schemas, so exact fingerprint validation and safe current-schema fallback are mandatory, not an optional optimization detail.
