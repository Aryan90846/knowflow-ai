// authenticate — verifies the access token and loads the user.
//
// Expected header:  Authorization: Bearer <access-token>
// On success, req.user holds the full user document (passwordHash excluded
// by select:false in the model) for controllers and authorize() to use.
// On ANY failure, a 401 with one generic message: distinguishing "expired"
// from "malformed" from "wrong signature" would help attackers (e.g.
// "expired" confirms the token was once valid).
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const { UnauthorizedError } = require('../utils/errors');
const asyncHandler = require('./asyncHandler');

const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    throw new UnauthorizedError('Authentication required');
  }
  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret);
  } catch (err) {
    throw new UnauthorizedError('Invalid or expired token');
  }
  // The token was valid, but the account may have been deleted since.
  // Re-checking the database here also means a role change takes effect
  // on the very next request — no waiting for the token to expire.
  const user = await User.findById(payload.sub);
  if (!user) {
    throw new UnauthorizedError('Invalid or expired token');
  }
  req.user = user;
  next();
});

module.exports = authenticate;
