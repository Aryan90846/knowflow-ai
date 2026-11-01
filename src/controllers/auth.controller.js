// Auth controller — thin by design.
//
// Each handler does exactly three things: (1) take validated input,
// (2) call the service, (3) send the response. No business logic lives
// here — hashing, rotation, and reuse detection are all in the service
// (Task 2), which is what makes them testable without HTTP.
//
// Response shape: { success: true, data: {...} }, matching the error
// shape ({ success: false, message }) from the central handler.
const env = require('../config/env');
const logger = require('../config/logger');
const User = require('../models/User');
const authService = require('../services/auth.service');
const asyncHandler = require('../middleware/asyncHandler');

// Device context stored with refresh tokens (Task 2) for a future
// "active sessions" list. req.ip is the direct client IP here; behind a
// proxy it needs `app.set('trust proxy', 1)` to be accurate.
function getMeta(req) {
  return { userAgent: req.get('user-agent') || null, ipAddress: req.ip || null };
}

// POST /api/auth/register — 201: a new resource (the user) was created.
// Returns the user AND a token pair, so the client is logged in immediately.
const register = asyncHandler(async (req, res) => {
  const user = await authService.registerUser(req.body);
  const { accessToken, refreshToken } = await authService.issueTokenPair(
    user,
    getMeta(req)
  );
  res.status(201).json({ success: true, data: { user, accessToken, refreshToken } });
});

// POST /api/auth/login — 200. The user document serializes through the
// toJSON transform (Task 1), so passwordHash never appears in the response
// even though login selected it from the database.
const login = asyncHandler(async (req, res) => {
  const user = await authService.loginUser(req.body);
  const { accessToken, refreshToken } = await authService.issueTokenPair(
    user,
    getMeta(req)
  );
  res.status(200).json({ success: true, data: { user, accessToken, refreshToken } });
});

// POST /api/auth/refresh — 200. Rotation happens inside the service:
// the presented token is revoked and a new pair is issued. Presenting the
// OLD token again afterwards triggers reuse detection (all sessions revoked).
const refresh = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.rotateRefreshToken(
    req.body.refreshToken,
    getMeta(req)
  );
  res.status(200).json({ success: true, data: { user, accessToken, refreshToken } });
});

// POST /api/auth/logout — always 200, even for unknown tokens. Logout is
// idempotent in the service, so revealing "that token never existed" would
// only help attackers probe for valid tokens.
const logout = asyncHandler(async (req, res) => {
  await authService.revokeRefreshToken(req.body.refreshToken);
  res.status(200).json({ success: true, message: 'Logged out' });
});

// GET /api/auth/me — protected. authenticate() already loaded req.user,
// so this handler only formats the response.
const me = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: { user: req.user } });
});

// POST /api/auth/forgot-password — always the same 200 response, whether
// the email exists or not. A different response for unknown emails would
// let attackers harvest registered addresses (enumeration).
// The existence check lives here deliberately: the approved Task 4 plan
// keeps the service untouched, and the token logic itself still lives in
// the service. (Moving this lookup into the service is a one-function
// refactor if we ever want the controller thinner.)
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  if (user) {
    const resetToken = await authService.createPasswordResetToken(user);
    if (env.nodeEnv !== 'production') {
      // DEV ONLY: there is no email provider yet (later phase), so the
      // token goes to the server console for Postman testing. In
      // production only the event is logged — never the token — so a
      // leaked production log cannot reset accounts.
      logger.info(
        `Password reset (DEV ONLY) for ${email}: use this token in ` +
          `POST /api/auth/reset-password: ${resetToken}`
      );
    } else {
      logger.info({ email }, 'Password reset requested');
    }
  }
  // Same message in both cases — and the token is NEVER in the response.
  res.status(200).json({
    success: true,
    message: 'If an account exists for this email, a password reset link has been sent.',
  });
});

// POST /api/auth/reset-password — public by design: the user is locked out,
// so there is no access token to authenticate with. The reset token IS
// the credential. On success all sessions are revoked (inside the
// service), so the response is a message only — returning a user object
// here could imply a session exists, but none does until the user logs
// in again with the new password.
const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPasswordWithToken(req.body.token, req.body.password);
  res.status(200).json({
    success: true,
    message: 'Password reset successful. Please log in with your new password.',
  });
});

module.exports = { register, login, refresh, logout, me, forgotPassword, resetPassword };
