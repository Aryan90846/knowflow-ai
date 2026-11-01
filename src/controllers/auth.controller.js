// Auth controller — thin by design.
//
// Each handler does exactly three things: (1) take validated input,
// (2) call the service, (3) send the response. No business logic lives
// here — hashing, rotation, and reuse detection are all in the service
// (Task 2), which is what makes them testable without HTTP.
//
// Response shape: { success: true, data: {...} }, matching the error
// shape ({ success: false, message }) from the central handler.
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

module.exports = { register, login, refresh, logout, me };
