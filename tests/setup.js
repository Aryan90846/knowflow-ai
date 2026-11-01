// Jest setup: give tests harmless local defaults if no .env exists yet.
// These are localhost URLs for local services, not credentials — no secrets here.
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.MONGO_URI =
  process.env.MONGO_URI || 'mongodb://localhost:27017/knowflow-test';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
process.env.QDRANT_URL = process.env.QDRANT_URL || 'http://localhost:6333';
// Test-only signing secret so env.js (which now requires JWT_ACCESS_SECRET)
// does not fail fast under Jest. Never a real credential — tests mint
// throwaway tokens with it and nothing else ever sees them.
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test-only-secret-never-use-in-production';
