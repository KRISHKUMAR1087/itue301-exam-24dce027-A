/**
 * Global error-handling middleware (must be registered last in app.js).
 * Maps Mongoose and request errors to clean JSON responses without ever leaking stack traces.
 */
// eslint-disable-next-line no-unused-vars
module.exports = (err, req, res, next) => {
  // 1. Mongoose Schema ValidationError -> 400 with field error messages
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors || {}).map((item) => item.message);
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors,
    });
  }

  // 2. MongoDB Duplicate Key Error (code 11000, e.g. email or appointmentNo) -> 409 Conflict
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'Field';
    return res.status(409).json({
      success: false,
      message: `${field} already exists`,
    });
  }

  // 3. Mongoose CastError (malformed ObjectId in URL params) -> 400 Bad Request
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid id',
    });
  }

  // 4. Malformed JSON request body -> 400 Bad Request
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON payload',
    });
  }

  // 5. Fallback for unexpected errors -> 500 (log internally, never expose stack trace)
  console.error('[ERROR]', err.message);
  return res.status(500).json({
    success: false,
    message: 'Internal server error',
  });
};
