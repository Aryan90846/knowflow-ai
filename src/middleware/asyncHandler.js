// asyncHandler — the Express 4 async trap, solved once.
//
// Express 4 does NOT catch errors thrown inside async route handlers: a
// rejected promise becomes an unhandled rejection and the client hangs
// (Express 5 fixes this natively, but we are on Express 4.x).
// Wrapping every handler with this converts rejections into next(err),
// which sends them to the central error handler in app.js.
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
