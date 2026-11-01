// Auth routes — the URL map for /api/auth.
//
// MIDDLEWARE ORDER MATTERS, and it is deliberate on every line:
//   limiter → validate → controller
// The limiter runs FIRST so a flood of even invalid requests still counts
// against the budget (rate limiting exists to stop floods, after all).
// Validation runs BEFORE the controller so handlers only ever see clean,
// normalized input (trimmed, lowercased, role stripped).
// For /me, authenticate() replaces the limiter/validator: the request is
// authorized by its token, not by its body (GET has no body to validate).
const express = require('express');
const {
  registerSchema,
  loginSchema,
  refreshSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} = require('../validators/auth.validator');
const validate = require('../middleware/validate');
const {
  loginLimiter,
  registerLimiter,
  refreshLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
} = require('../middleware/rateLimit');
const authenticate = require('../middleware/authenticate');
const authController = require('../controllers/auth.controller');

const router = express.Router();

router.post(
  '/register',
  registerLimiter,
  validate(registerSchema),
  authController.register
);
router.post('/login', loginLimiter, validate(loginSchema), authController.login);
router.post(
  '/refresh',
  refreshLimiter,
  validate(refreshSchema),
  authController.refresh
);
router.post('/logout', validate(refreshSchema), authController.logout);
router.get('/me', authenticate, authController.me);

// Public by design: the user is locked out, so no authenticate() here —
// the reset token in the request body is the credential (see controller).
router.post(
  '/forgot-password',
  forgotPasswordLimiter,
  validate(forgotPasswordSchema),
  authController.forgotPassword
);
router.post(
  '/reset-password',
  resetPasswordLimiter,
  validate(resetPasswordSchema),
  authController.resetPassword
);

module.exports = router;
