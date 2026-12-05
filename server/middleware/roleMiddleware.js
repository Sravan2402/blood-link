/**
 * Role authorization middleware. Usage:
 *   router.post("/x", authMiddleware, authorize("HOSPITAL"), handler)
 * Returns 403 for wrong role, 401 only when no/partial auth happened earlier.
 */
const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user || !req.user.role) {
    return res.status(401).json({ success: false, message: "Not authenticated" });
  }
  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "You do not have permission to perform this action.",
      required_roles: allowedRoles,
    });
  }
  next();
};

module.exports = { authorize };
