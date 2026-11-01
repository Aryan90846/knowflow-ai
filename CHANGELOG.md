# Changelog

## v2 — Gemini model + SDK migration and Phase 2 review fixes

### What changed and why

**1. Embedding model: `text-embedding-004` → `gemini-embedding-2`**
`text-embedding-004` is retired. `gemini-embedding-2` is Google's current
recommended embedding model for new projects (Qdrant docs, Gemini docs):
3072-dimensional vectors by default, 8192 input tokens (vs 2048), and no
published shutdown date — unlike `gemini-embedding-001`, which is scheduled
to shut down in May 2028. Files: `.env.example`, `src/config/env.js`.

**2. Chat model: `gemini-2.0-flash` → `gemini-3.8-flash`**
The 2.0 models are retired, and `gemini-2.5-flash` itself reached its
shutdown date in October 2026. `gemini-3.8-flash` is the current GA Flash
model (1M-token context, free tier available via the Gemini API).
Files: `.env.example`, `src/config/env.js`.

**3. SDK migration: `@google/generative-ai` → `@google/genai`**
The old SDK is deprecated (end-of-life November 2025); `@google/genai`
(GA since May 2025) is Google's recommended SDK. Its API differs, so
`src/config/gemini.js` was rewritten: `new GoogleGenAI({ apiKey })`,
`ai.models.embedContent({ model, contents })` returning
`response.embeddings[0].values`, `ai.models.generateContent(...)` returning
`.text`, and `ai.models.generateContentStream(...)` as an async generator.
The module now implements the Phase 1 AIProvider interface
(`generateEmbedding`, `generateResponse`, `generateStreamingResponse`)
instead of exposing raw model objects. Files: `package.json`,
`src/config/gemini.js`, `scripts/test-connections.js`.

**4. One dimension constant everywhere: `GEMINI_EMBED_DIMENSIONS=3072`**
Previously the dimension (768) was hardcoded in the connection test and
only implied by the model elsewhere. Now a single validated constant in
`.env` / `env.js` drives: the Gemini provider (which throws on mismatch),
the Qdrant test collection size, and the connection test's assertion.
Phase 8 indexing/search must read the same constant. No code sets
`outputDimensionality`, so the model default (3072) is what you get.
Files: `.env.example`, `src/config/env.js`, `src/config/gemini.js`,
`scripts/test-connections.js`.

**5. Real bug found in review: Qdrant `createCollection` parameter**
The Phase 2 test used `vectors_config`, which is the REST API field name.
The JS client's `createCollection` destructures `vectors` and silently
drops unknown keys — so the call would have failed (or created a broken
collection) the first time you ran it against real Qdrant. Fixed to
`vectors: { size, distance }`, verified against the installed client's
type definitions. The test also now deletes a leftover temp collection
before creating it, so a crashed run can't break the next one.
File: `scripts/test-connections.js`.

**6. Real bug found in review: duplicate Redis error listener**
`server.js` attached its own Redis `error` listener on top of the
once-only handler in `src/config/redis.js`, which would have reintroduced
the per-retry log spam the once-only handler was written to prevent.
Removed; `redis.js` owns that logging. File: `src/server.js`.

**7. Connection test now tests the real provider**
The Gemini check previously duplicated SDK calls inline. It now calls
`generateEmbedding()` from `src/config/gemini.js` — so a PASS proves the
exact code path Phase 8 will use, including the dimension assertion.
File: `scripts/test-connections.js`.

### Reviewed, deliberately not changed

- **Express 4.x (not 5.x):** Express 5 is a breaking major (routing and
  query-parser changes). Phase 2 stays on the stable 4.x line; upgrading
  is a separate, deliberate decision, not a drive-by change.
- **Zod 3.x (not 4.x), Mongoose 8.x, BullMQ 5.x, ioredis 5.x,
  @qdrant/js-client-rest 1.x:** current, stable majors; no action needed.
- **multer 1.4.4-lts.1:** already fixed in Phase 2 (CVE in 1.4.4).
- **docker-compose.yml:** ports, credentials, and URLs verified consistent
  with `.env.example` (MongoDB 27017 + `authSource=admin`, Redis 6379,
  Qdrant 6333). `qdrant:latest` intentionally floats for local dev;
  production would pin a version.
- **bcrypt 5.x:** kept as specified; the Windows build-tools note in the
  README troubleshooting table still applies.

### If you already created a `.env` from the old `.env.example`

Update these three lines (or re-copy `.env.example` and re-enter your key):

```
GEMINI_EMBED_MODEL=gemini-embedding-2
GEMINI_CHAT_MODEL=gemini-3.8-flash
GEMINI_EMBED_DIMENSIONS=3072
```

Then re-run `npm run test:connections`. Nothing else in your setup changes.

## v1 — Initial Phase 2 delivery

Project initialization, Docker infrastructure (MongoDB + Redis + Qdrant),
environment validation, API server + worker as separate processes,
connection test script, health test, README with setup guide.
