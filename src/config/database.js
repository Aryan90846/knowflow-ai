// MongoDB connection (Mongoose).
// serverSelectionTimeoutMS: 5000 means: if MongoDB is unreachable, fail
// after 5 seconds instead of hanging for the 30-second default.
// A fast, clear failure is much easier to debug than a silent hang.
const mongoose = require('mongoose');
const env = require('./env');
const logger = require('./logger');

async function connectDB() {
  try {
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 });
    logger.info('MongoDB connected');
  } catch (err) {
    logger.error(
      { err: err.message },
      'MongoDB connection failed — is Docker running? Check with: docker compose ps'
    );
    process.exit(1); // fail fast: an API without its database serves nothing useful
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB };
