// Auth service — ALL authentication logic lives here, not in controllers.
//
// Controllers (Task 3) will only validate input, call these functions, and
// send the response. That separation is what makes this code unit-testable:
// every function below can be tested without HTTP (Task 6 does exactly that).
//
// SECURITY MODEL (read this before changing anything):
//   - Access tokens are short-lived JWTs (15 min), stateless, NOT revocable.
//     They carry ONLY the user id — no role, no email — so they leak nothing
//     and can never go stale when a role changes.
//   - Refresh tokens are opaque random strings (NOT JWTs). They live 7 days
//     and ARE revocable, because each one is stored in MongoDB as a SHA-256
//     hash. The raw token exists only in the client's hands.
//   - A refresh token is single-use: every /refresh rotates it. Presenting
//     an already-rotated (revoked) token is treated as theft, and ALL of
//     that user's refresh tokens are revoked immediately.
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const env = require('../config/env');
const logger = require('../config/logger');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const {
  BadRequestError,
  ConflictError,
  UnauthorizedError,
} = require('../utils/errors');

// bcrypt cost factor: one hash takes roughly 250ms on a modern CPU.
// Slow enough that brute-forcing a leaked hash database is impractical,
// fast enough that login still feels instant. Raising it to 13+ roughly
// doubles login latency for marginal security gain.
const BCRYPT_COST = 12;

// Refresh-token lifetime: 7 days. A plain constant, not a JWT expiry,
// because refresh tokens are opaque strings, not JWTs.
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Passwords
// ---------------------------------------------------------------------------

// One-way hash. bcrypt salts automatically, so the same password hashed
// twice produces two different strings — a leaked database cannot be
// attacked with precomputed rainbow tables.
async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

// bcrypt.compare is timing-safe by design: it always takes the same time
// whether the password is right or wrong, so response time cannot leak
// how close a guess was.
async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

// The token's payload carries ONLY the user id, in the standard `sub`
// (subject) claim. Role is deliberately absent: roles change, and a token
// minted before the change would otherwise carry a stale role for 15
// minutes. Task 3's authorize middleware reads the role fresh from the
// database instead.
function generateAccessToken(user) {
  return jwt.sign({ sub: user._id.toString() }, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpiry,
  });
}

// 512 bits of randomness, hex-encoded. Guessing is infeasible, and because
// the token is opaque (no payload to decode), it reveals nothing at all.
function generateOpaqueToken() {
  return crypto.randomBytes(64).toString('hex');
}

// SHA-256 is one-way: the hash cannot be turned back into the token.
// That is the whole point of storing hashes — a database leak alone must
// never yield usable tokens. (SHA-256 is NOT a password hash: it is fast,
// which is fine here because the input is 512 random bits, not a human
// password. Passwords get bcrypt precisely because they are guessable.)
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Mint a fresh token pair for a user and store the refresh token's hash.
// Returns the RAW refresh token exactly once — the caller must send it to
// the client and never log or store it raw anywhere else.
async function issueTokenPair(user, meta = {}, rotatedFrom = null) {
  const accessToken = generateAccessToken(user);
  const refreshToken = generateOpaqueToken();
  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    rotatedFrom,
    userAgent: meta.userAgent || null,
    ipAddress: meta.ipAddress || null,
  });
  return { accessToken, refreshToken };
}

// ---------------------------------------------------------------------------
// Registration & login
// ---------------------------------------------------------------------------

async function registerUser({ name, email, password }) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new ConflictError('Email already registered');
  }
  const passwordHash = await hashPassword(password);
  try {
    // Role is NOT accepted here — not even from other server code. Every
    // new user is a 'user'; admins are promoted out-of-band (Task 3 note).
    return await User.create({ name, email, passwordHash });
  } catch (err) {
    // Race-condition backstop: two requests can both pass the findOne check
    // above. The unique index on email makes MongoDB reject the second
    // insert with code 11000 — translate it into the same clean error.
    if (err.code === 11000) {
      throw new ConflictError('Email already registered');
    }
    throw err;
  }
}

async function loginUser({ email, password }) {
  // +passwordHash: the field is select:false (Task 1), so opt in for this
  // one query. The returned document carries the hash in memory, but the
  // toJSON transform strips it before anything is ever serialized.
  const user = await User.findOne({ email }).select('+passwordHash');
  // SAME error for "no such email" and "wrong password". Different messages
  // would let an attacker enumerate which emails have accounts.
  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    throw new UnauthorizedError('Invalid email or password');
  }
  return user;
}

// ---------------------------------------------------------------------------
// Refresh-token rotation & reuse detection
// ---------------------------------------------------------------------------

async function revokeAllRefreshTokens(userId) {
  await RefreshToken.updateMany({ userId, revoked: false }, { revoked: true });
}

// Logout: revoke one token. Idempotent on purpose — logging out twice, or
// with an already-expired token, still succeeds. Logout must never leak
// whether a token existed.
async function revokeRefreshToken(refreshToken) {
  await RefreshToken.updateOne(
    { tokenHash: hashToken(refreshToken) },
    { revoked: true }
  );
}

async function rotateRefreshToken(refreshToken, meta = {}) {
  const tokenHash = hashToken(refreshToken);
  const stored = await RefreshToken.findOne({ tokenHash });

  // One generic message for every failure mode. Telling the caller whether
  // the token "never existed" vs "expired" vs "was revoked" would leak
  // information about other users' sessions.
  const invalid = () => new UnauthorizedError('Invalid or expired refresh token');

  if (!stored) throw invalid();

  if (stored.revoked) {
    // REUSE DETECTION: a revoked token should NEVER be presented again —
    // a legitimate client always holds the newest token. The only way an
    // old token reappears is if it was copied. Assume the whole account's
    // sessions are compromised and revoke them all, forcing re-login.
    await revokeAllRefreshTokens(stored.userId);
    logger.warn(
      { userId: stored.userId.toString() },
      'Refresh token reuse detected — all sessions revoked'
    );
    throw invalid();
  }

  if (stored.expiresAt < new Date()) {
    // The TTL index deletes expired rows eventually, but not instantly —
    // so check expiry explicitly instead of trusting the row's presence.
    throw invalid();
  }

  // ATOMIC CLAIM: mark the old token revoked only if it is still unrevoked.
  // If two requests present the same token at the same instant, only one
  // update matches; the loser falls through to reuse handling below.
  // (A plain find + save would let both rotations succeed.)
  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: stored._id, revoked: false },
    { revoked: true },
    { new: true }
  );
  if (!claimed) {
    // Lost the race — another request rotated this token first. We cannot
    // tell a legitimate retry from an attacker replay, so fail closed:
    // revoke everything and force re-login.
    await revokeAllRefreshTokens(stored.userId);
    logger.warn(
      { userId: stored.userId.toString() },
      'Concurrent refresh token rotation — all sessions revoked'
    );
    throw invalid();
  }

  const user = await User.findById(stored.userId);
  if (!user) {
    // Account was deleted while the session was still alive.
    throw invalid();
  }

  const pair = await issueTokenPair(user, meta, stored._id);
  return { user, ...pair };
}

// ---------------------------------------------------------------------------
// Password reset (endpoints arrive in Task 4; the token logic lives here)
// ---------------------------------------------------------------------------

// Creates a reset token, stores ONLY its hash, and returns the raw token
// ONCE. The caller (Task 4) delivers it to the user; it must never be
// logged raw or returned in any other API response.
async function createPasswordResetToken(user) {
  const resetToken = generateOpaqueToken();
  user.resetPasswordTokenHash = hashToken(resetToken);
  user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  await user.save();
  return resetToken;
}

async function resetPasswordWithToken(token, newPassword) {
  // The expiry check is part of the query: an expired token matches nothing.
  // +resetPasswordTokenHash is needed because the field is select:false.
  const user = await User.findOne({
    resetPasswordTokenHash: hashToken(token),
    resetPasswordExpires: { $gt: new Date() },
  }).select('+resetPasswordTokenHash');
  if (!user) {
    // 400, not 401: there is no authenticated session here, and the token
    // in the request itself is invalid — that is a bad request.
    throw new BadRequestError('Invalid or expired reset token');
  }
  user.passwordHash = await hashPassword(newPassword);
  user.resetPasswordTokenHash = null;
  user.resetPasswordExpires = null;
  await user.save();
  // Password changed = every existing session is suspect. Log the user out
  // everywhere; the new password is required to log back in.
  await revokeAllRefreshTokens(user._id);
  return user;
}

module.exports = {
  hashPassword,
  verifyPassword,
  generateAccessToken,
  issueTokenPair,
  registerUser,
  loginUser,
  rotateRefreshToken,
  revokeRefreshToken,
  revokeAllRefreshTokens,
  createPasswordResetToken,
  resetPasswordWithToken,
};
