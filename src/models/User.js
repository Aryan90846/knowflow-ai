// User model — one document per person who can log in.
//
// This model stores ONLY authentication data. Profile details, organization
// memberships, and workspace roles live in other models (Phases 4+).
// Keeping auth data separate is what makes it auditable and safe.
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      // unique: true creates a UNIQUE INDEX in MongoDB — the database itself
      // rejects a second user with the same email, even if two requests race.
      // (Mongoose validation alone could not guarantee that.)
      unique: true,
      lowercase: true, // 'User@Example.com' and 'user@example.com' are the same account
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      // select: false means this field is EXCLUDED from query results unless
      // explicitly requested with .select('+passwordHash'). A forgotten
      // `res.json(user)` can therefore never leak the hash. Login (Task 2)
      // is the only place that opts in.
      select: false,
    },
    // PLATFORM role (Phase 3 RBAC). This is NOT a workspace role:
    // workspace roles (Admin/Manager/Member) arrive in Phase 4 as membership
    // records. A platform 'admin' can access future admin-dashboard APIs.
    // Clients can NEVER set this field — the register validator (see
    // validators/auth.validator.js) does not accept it, and Zod strips
    // unknown keys, so { role: 'admin' } in a request body is ignored.
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    // Password-reset fields (Task 4). The token itself is NEVER stored —
    // only its SHA-256 hash, so a database leak alone cannot reset accounts.
    resetPasswordTokenHash: { type: String, default: null, select: false },
    resetPasswordExpires: { type: Date, default: null },
  },
  { timestamps: true } // adds createdAt and updatedAt automatically
);

// Defense in depth: even if a query explicitly selects the hash, JSON
// responses still strip every sensitive field. Controllers should rely on
// this instead of remembering to delete fields by hand.
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.passwordHash;
    delete ret.resetPasswordTokenHash;
    delete ret.resetPasswordExpires;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
