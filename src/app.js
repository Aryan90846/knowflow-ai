// Express application middleware chain, routes, error handling.
// NOTE: this file does NOT listen on a port and does NOT connect to any
// database. That separation is what makes it testable: tests import `app`
// and hit it with Supertest without starting a real server.
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const env = require('./config/env');
const authRoutes = require('./routes/auth.routes');

const app = express();

// Helmet sets secure HTTP headers (XSS protection, no MIME sniffing, ...).
app.use(helmet());

// CORS: only our own frontend origin may call the API from a browser.
// Without this, any website could make your browser send requests here.
app.use(cors({ origin: env.clientUrl }));

app.use(express.json({ limit: '10mb' }));

// Health check used by Docker, uptime monitors, and our own tests.
// It deliberately does NOT touch the database: "is the process alive?"
// is a different question from "are the services healthy?".
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// Auth API (Phase 3). Mounted before the 404 handler so its routes resolve.
app.use('/api/auth', authRoutes);

// 404 for unknown routes (must come after all real routes).
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

// Central error handler every error in the app funnels here, so
// controllers never format error responses themselves. Four arguments
// (err, req, res, next) is how Express recognizes an error handler.
app.use((err, req, res, next) => {
  const status = err.statusCode || 500;
  console.error(err);
  res.status(status).json({
    success: false,
    // Never leak internal details (stack traces, driver errors) to clients.
    message: status === 500 ? 'Internal server error' : err.message,
    // Field-level validation details ride along on 4xx errors only;
    // 500s never expose internals.
    ...(err.details && status !== 500 ? { details: err.details } : {}),
  });
});

module.exports = app;
