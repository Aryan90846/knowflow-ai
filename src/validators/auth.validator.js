// Zod validators for auth endpoints.
//
// WHY validate here, not in the controller? Controllers should only
// orchestrate (call the service, send the response). Validation is a
// separate, testable concern: these schemas can be checked without HTTP,
// reused by any route, and they produce field-by-field error messages.
//
// ZOD BEHAVIOR TO KNOW: by default, .parse() STRIPS unknown keys instead
// of rejecting them. That is a security feature here: a register request
// containing { role: 'admin' } parses successfully but the role key is
// dropped, so a client can never self-promote. (Task 3's validate
// middleware turns Zod errors into 400 responses.)
const { z } = require('zod');

// Shared rules, defined once so register and reset-password cannot drift.
const emailRule = z.string().trim().toLowerCase().email('Invalid email address');
const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password cannot exceed 128 characters');
// NOTE on bcrypt: bcrypt only uses the first 72 BYTES of a password.
// A 100-character password still works — it is just truncated internally.
// Length (8+) matters far more than forced symbols; current NIST guidance
// agrees, which is why there is no "must contain a special character" rule.

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: emailRule,
  password: passwordRule,
  // No `role` field on purpose — see the User model comment.
});

const loginSchema = z.object({
  email: emailRule,
  // Login only requires a non-empty password: telling an attacker their
  // password is "too short" on login leaks information about real accounts.
  password: z.string().min(1, 'Password is required'),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

const forgotPasswordSchema = z.object({
  email: emailRule,
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  password: passwordRule,
});

module.exports = {
  registerSchema,
  loginSchema,
  refreshSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
};
