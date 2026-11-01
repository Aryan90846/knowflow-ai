// Structured JSON logging with Pino.
// Why JSON, not console.log strings? In production, logs are collected by
// tools that search and filter by fields (level, message, requestId).
// JSON lines are machine-readable; pretty text is not.
const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
});

module.exports = logger;
