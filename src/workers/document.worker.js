// Background worker entry point. Run with: npm run worker:dev
//
// This is a SEPARATE process from the API server, on purpose. Slow,
// retryable work (PDF parsing, embedding API calls) must never block
// HTTP requests, and a worker can be scaled or restarted independently.
//
// The actual pipeline (extract → chunk → embed → upsert to Qdrant) is
// built in Phases 6–8. Until then, the worker REFUSES document jobs
// loudly instead of pretending to process them: a job must never report
// success without doing the work. What Phase 2 verifies is that the
// worker process boots, connects to MongoDB and Redis, and listens.
const { Worker } = require('bullmq');
const { connectDB, disconnectDB } = require('../config/database');
const { createRedisConnection } = require('../config/redis');
const logger = require('../config/logger');

async function start() {
  await connectDB();

  const worker = new Worker(
    'document-processing',
    async (job) => {
      // Phase 6 replaces this with the real pipeline.
      throw new Error(
        `Document job ${job.id} cannot run yet: the processing pipeline is built in Phase 6. ` +
          'This fail-loud behavior is deliberate.'
      );
    },
    { connection: createRedisConnection(), concurrency: 5 }
  );

  worker.on('ready', () => logger.info('Document worker ready, waiting for jobs...'));
  worker.on('failed', (job, err) =>
    logger.error({ jobId: job && job.id, err: err.message }, 'Job failed')
  );
  worker.on('error', (err) => logger.error({ err }, 'Worker error'));

  const shutdown = async (signal) => {
    logger.info(`${signal} received — closing worker...`);
    await worker.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
