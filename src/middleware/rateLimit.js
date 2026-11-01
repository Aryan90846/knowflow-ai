// Auth-specific rate limiters (express-rate-limit).
//
// All limiters share our JSON error shape ({ success: false, message })
// instead of the library's default plain-text 429, so clients see one
// consistent format. standardHeaders adds RateLimit-* headers; legacyHeaders
// disables the older X-RateLimit-* headers.
//
// LIMITATIONS TO KNOW (interview-worthy):
//   - Keyed by IP, not by account: an attacker rotating IPs can dodge it,
//     and many users behind one office IP share a budget. Account-level
//     lockout is the next hardening layer, not a replacement.
//   - In-memory store: counters live in this process only. Restarting the
//     server resets them, and a second server instance has its own counts.
//     A Redis store fixes both — a later production-hardening step.
const rateLimit = require('express-rate-limit');

function authLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ success: false, message });
    },
  });
}

// Login: 10 attempts per 15 minutes per IP. bcrypt already slows each
// guess to ~250ms; this caps the attempt rate on top, so even a slow
// guesser is locked out quickly.
const loginLimiter = authLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many login attempts. Please try again in 15 minutes.',
});

// Registration: 10 accounts per hour per IP. The abuse to stop here is
// mass account creation, not password guessing, so the window is longer.
const registerLimiter = authLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'Too many accounts created from this IP. Please try again later.',
});

// Refresh: 30 per 15 minutes per IP. Refresh tokens are 512-bit random,
// so guessing is infeasible; this only stops floods, and the limit is
// generous so legitimate clients (multiple tabs, retries) never hit it.
const refreshLimiter = authLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many refresh attempts. Please try again later.',
});

// Forgot-password: 5 requests per hour per IP. The abuse to stop here is
// reset-request spam against a victim's inbox (once email exists) and
// log flooding today. Five per hour is plenty for a legitimate user,
// who rarely requests more than one or two.
const forgotPasswordLimiter = authLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: 'Too many password reset requests from this IP. Please try again later.',
});

// Reset-password: 10 attempts per 15 minutes per IP. Defense in depth:
// the token itself is 512-bit random and single-use, so guessing is
// already infeasible — this limiter exists so a token-guessing flood
// still costs the attacker a lockout instead of unlimited free tries.
const resetPasswordLimiter = authLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many password reset attempts. Please try again in 15 minutes.',
});

module.exports = {
  loginLimiter,
  registerLimiter,
  refreshLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
};
