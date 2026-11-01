// Connection test — run with: npm run test:connections
//
// Tests MongoDB, Redis, Qdrant and (if configured) Gemini, one by one.
// Exit code 0 = all required services PASS. Gemini may SKIP if no key yet.
// This script never prints secret values — only PASS / FAIL / SKIP lines.
//
// How to read the output:
//   PASS  -> that service is reachable and working.
//   FAIL  -> fix the hint on that line, then re-run. Do not proceed.
//   SKIP  -> acceptable in Phase 2 for Gemini only (add the key before Phase 8).
require('dotenv').config();
const mongoose = require('mongoose');
const Redis = require('ioredis');
const { QdrantClient } = require('@qdrant/js-client-rest');
const env = require('../src/config/env');

function report(name, status, detail = '') {
  console.log(`[${status}] ${name}${detail ? ` — ${detail}` : ''}`);
}

async function testMongo() {
  try {
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.db.admin().ping();
    report('MongoDB', 'PASS', `connected to ${mongoose.connection.host}`);
    return true;
  } catch (err) {
    report('MongoDB', 'FAIL', `is Docker running? Run: docker compose ps. Error: ${err.message}`);
    return false;
  }
}

async function testRedis() {
  const redis = new Redis(env.redisUrl, { maxRetriesPerRequest: 1 });
  // Swallow connection errors here — testRedis reports them as FAIL itself.
  redis.on('error', () => {});
  try {
    const pong = await redis.ping();
    await redis.set('knowflow:test', 'ok');
    const value = await redis.get('knowflow:test');
    await redis.del('knowflow:test');
    report('Redis', 'PASS', `ping=${pong}, read/write roundtrip=${value}`);
    return true;
  } catch (err) {
    report('Redis', 'FAIL', `is Docker running? Run: docker compose ps. Error: ${err.message}`);
    return false;
  } finally {
    redis.disconnect();
  }
}

async function testQdrant() {
  try {
    const qdrant = new QdrantClient({ url: env.qdrantUrl, apiKey: env.qdrantApiKey });
    const before = await qdrant.getCollections();
    // Write test: create a temporary collection, then delete it again.
    // A read-only "it answers" check would not prove we can store vectors.
    // NOTE: the JS client's createCollection takes `vectors`, not the REST
    // API's `vectors_config` — passing the wrong key silently drops the
    // vector config and the call fails. The size comes from the same
    // GEMINI_EMBED_DIMENSIONS constant the provider and Phase 8 use.
    const testName = 'knowflow_connection_test';
    // A previous crashed run may have left the collection behind; remove it
    // first so the create below does not fail with "already exists".
    await qdrant.deleteCollection(testName).catch(() => {});
    await qdrant.createCollection(testName, {
      vectors: { size: env.geminiEmbedDimensions, distance: 'Cosine' },
    });
    await qdrant.deleteCollection(testName);
    report(
      'Qdrant',
      'PASS',
      `reachable, ${before.collections.length} existing collection(s), create/delete works ` +
        `(vector size ${env.geminiEmbedDimensions})`
    );
    return true;
  } catch (err) {
    report('Qdrant', 'FAIL', `check docker compose ps and QDRANT_URL. Error: ${err.message}`);
    return false;
  }
}

async function testGemini() {
  if (!env.geminiApiKey) {
    report('Gemini', 'SKIP', 'GEMINI_API_KEY not set — add it to .env, then re-run');
    return null;
  }
  try {
    // Tests the REAL provider module the app will use (src/config/gemini.js),
    // not a duplicate SDK call — so a PASS here means Phase 8's embedding
    // path is already proven. The provider itself asserts the dimension
    // matches GEMINI_EMBED_DIMENSIONS.
    const { generateEmbedding } = require('../src/config/gemini');
    const values = await generateEmbedding('KnowFlow connection test');
    report(
      'Gemini',
      'PASS',
      `embedding works (${env.geminiEmbedModel}, ${values.length} dimensions, ` +
        `matches GEMINI_EMBED_DIMENSIONS=${env.geminiEmbedDimensions})`
    );
    return true;
  } catch (err) {
    report('Gemini', 'FAIL', `check your API key and model name. Error: ${err.message}`);
    return false;
  }
}

(async () => {
  console.log('KnowFlow connection test\n');
  const mongo = await testMongo();
  const redis = await testRedis();
  const qdrant = await testQdrant();
  const gemini = await testGemini();
  await mongoose.disconnect();

  console.log('\nSummary:');
  const requiredOk = mongo && redis && qdrant;
  console.log(
    requiredOk
      ? 'All required services are connected. Phase 2 infrastructure: DONE.'
      : 'Some required services failed. Fix the FAIL lines above, then re-run.'
  );
  if (gemini === null) {
    console.log('Note: Gemini is SKIP — add GEMINI_API_KEY before Phase 8.');
  }
  process.exit(requiredOk ? 0 : 1);
})();
