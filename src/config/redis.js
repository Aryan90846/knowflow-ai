// Redis connections (ioredis).
//
// BullMQ REQUIRES maxRetriesPerRequest: null. With retries enabled, a
// command could run more than once, and BullMQ cannot guarantee its
// exactly-once job semantics — so it refuses to start. This option is
// not a preference; it is a hard requirement of the library.
//
// Two kinds of connections exist in this project:
//  - redisClient: one shared connection for normal use (cache, health checks).
//  - createRedisConnection(): a FRESH connection each time, for BullMQ.
//    BullMQ blocks its connections, so the queue and the worker must never
//    share one connection with anything else.
const Redis = require('ioredis');
const env = require('./env');

function createRedisConnection() {
  return new Redis(env.redisUrl, { maxRetriesPerRequest: null });
}

const redisClient = createRedisConnection();

// Log only the FIRST connection error. ioredis retries (and reconnects
// automatically if Redis comes up later) — logging every retry would
// flood the console. One clear line is enough to tell you what's wrong.
let redisErrorLogged = false;
redisClient.on('error', (err) => {
  if (!redisErrorLogged) {
    redisErrorLogged = true;
    console.error('Redis error (further retries will be silent):', err.message);
  }
});

module.exports = { redisClient, createRedisConnection };
