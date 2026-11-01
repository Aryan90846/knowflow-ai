// authorize — platform-role gate. Usage:
//   router.get('/admin', authenticate, authorize('admin'), handler)
//
// PLATFORM roles only (user/admin). Workspace roles (Admin/Manager/Member)
// arrive in Phase 4 as a different middleware that checks membership
// records — this one only reads req.user.role, which authenticate() set.
//
// 401 vs 403, kept distinct on purpose:
//   401 = you are not authenticated (no/invalid token) — authenticate's job.
//   403 = you ARE authenticated, but your role may not do this.
// If authenticate() did not run first, req.user is missing and this
// correctly reports 401 rather than crashing or leaking a 403.
const { ForbiddenError, UnauthorizedError } = require('../utils/errors');

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError('Insufficient permissions'));
    }
    return next();
  };
}

module.exports = authorize;
