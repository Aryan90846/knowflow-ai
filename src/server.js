// API server entry point. Run with: npm run dev
//
// This process ONLY serves HTTP. Background jobs live in
// workers/document.worker.js, a separate process. Two terminals,
// two processes, one codebase — that separation is the whole point:
// slow work must never block HTTP responses.
const env = require('./config/env');
const app = require('./app');
const { connectDB, disconnectDB } = require('./config/database');
const { redisClient } = require('./config/redis');
const logger = require('./config/logger');

async function start() {
  await connectDB(); // exits the process if MongoDB is unreachable (fail fast)
  // Note: no Redis error listener here — src/config/redis.js already logs
  // the first connection error once. A second listener would log every
  // retry and flood the console.

  const server = app.listen(env.port, () => {
    logger.info(`KnowFlow API listening on http://localhost:${env.port}`);
    logger.info(`Health check: http://localhost:${env.port}/health`);
  });

  // Graceful shutdown: stop accepting requests, then close connections.
  // Without this, Ctrl+C can leave hanging connections and half-written data.
  const shutdown = async (signal) => {
    logger.info(`${signal} received — shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      redisClient.disconnect();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
