// Qdrant client (vector database).
//
// Qdrant is HTTP-based, so there is no persistent connection to open here
// the way Mongoose or Redis open one. This client is created once and
// reused; whether Qdrant is actually reachable is verified by
// scripts/test-connections.js (and surfaces as a clear error on first use).
const { QdrantClient } = require('@qdrant/js-client-rest');
const env = require('./env');

const qdrant = new QdrantClient({
  url: env.qdrantUrl,
  apiKey: env.qdrantApiKey, // undefined locally; required on Qdrant Cloud
});

module.exports = { qdrant };
