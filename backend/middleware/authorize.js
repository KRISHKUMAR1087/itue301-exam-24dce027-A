/**
 * Role-based access control (RBAC) middleware factory.
 * Returns 403 Forbidden if the authenticated user's role is not in the allowed list.
 */
module.exports = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: you do not have permission for this resource',
    });
  }
  return next();
};
