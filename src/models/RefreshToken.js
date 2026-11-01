// RefreshToken model — server-side record of every issued refresh token.
//
// WHY store refresh tokens at all? Access tokens are stateless JWTs and
// cannot be revoked before expiry — that is acceptable because they live
// only 15 minutes. Refresh tokens live 7 days, so they MUST be revocable:
// logout, password change, and suspected theft all need a kill switch.
// Storing them (hashed) gives us that switch.
//
// WHAT is stored: the SHA-256 hash of the token, never the token itself.
// The raw token exists only in the client's hands and in transit. If the
// database leaks, the hashes cannot be used as tokens (SHA-256 is one-way).
const mongoose = require('mongoose');

const refreshTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true, // "revoke all tokens for this user" must be a fast query
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true, // one stored row per issued token, by definition
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revoked: {
      type: Boolean,
      default: false,
    },
    // Rotation chain: when token B replaces token A, B.rotatedFrom = A._id.
    // This is what makes reuse detection possible — if A is presented after
    // B exists, we know A was already rotated (and possibly stolen).
    rotatedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RefreshToken',
      default: null,
    },
    // Optional device context, useful for a future "active sessions" list.
    userAgent: { type: String, default: null },
    ipAddress: { type: String, default: null },
  },
  { timestamps: true }
);

// TTL INDEX: MongoDB automatically deletes documents once expiresAt passes
// (a background thread runs roughly every 60 seconds). Expired tokens clean
// themselves up — no cron job, no manual cleanup code.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('RefreshToken', refreshTokenSchema);
