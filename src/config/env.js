// Loads .env and validates configuration at startup.
//
// Design rule: FAIL FAST on missing infrastructure config.
// A server that cannot reach its database should crash immediately with a
// clear message — not boot up and answer every request with a 500.
// The one exception is GEMINI_API_KEY: AI features arrive in Phase 8,
// so a missing key is a warning, not a startup failure.

require('dotenv').config();

const required = ['MONGO_URI', 'REDIS_URL', 'QDRANT_URL', 'JWT_ACCESS_SECRET'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`\nMissing required environment variables: ${missing.join(', ')}`);
  console.error('Copy .env.example to .env and fill in the values, then restart.\n');
  process.exit(1);
}

if (!process.env.GEMINI_API_KEY) {
  console.warn(
    'Warning: GEMINI_API_KEY is not set. AI features will report "not configured" until you add it.'
  );
}

function parseGeminiEmbedDimensions() {
  const value = parseInt(process.env.GEMINI_EMBED_DIMENSIONS || '3072', 10);
  if (!Number.isInteger(value) || value <= 0) {
    console.error(
      `\nInvalid GEMINI_EMBED_DIMENSIONS: "${process.env.GEMINI_EMBED_DIMENSIONS}". ` +
        'It must be a positive integer matching your embedding model (3072 for gemini-embedding-2).\n'
    );
    process.exit(1);
  }
  return value;
}

module.exports = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',

  mongoUri: process.env.MONGO_URI,
  redisUrl: process.env.REDIS_URL,

  qdrantUrl: process.env.QDRANT_URL,
  // undefined locally — Qdrant needs no key on localhost; required on Qdrant Cloud.
  qdrantApiKey: process.env.QDRANT_API_KEY || undefined,

  // Auth: the access-token signing secret. REQUIRED — there is deliberately
  // no fallback: a hardcoded secret would let anyone forge tokens.
  // Refresh tokens need no JWT secret at all: they are opaque random
  // strings stored as hashes (see services/auth.service.js), and their
  // 7-day lifetime is the REFRESH_TOKEN_TTL_MS constant there.
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET,
  jwtAccessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',

  aiProvider: process.env.AI_PROVIDER || 'gemini',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiEmbedModel: process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-2',
  geminiChatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-3.8-flash',
  // Embedding dimension — MUST equal the embedding model's default output.
  // gemini-embedding-2 returns 3072-dimensional vectors unless
  // outputDimensionality is set (we never set it). Qdrant collections, the
  // connection test, and Phase 8 indexing all read this one constant.
  geminiEmbedDimensions: parseGeminiEmbedDimensions(),

  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
};
