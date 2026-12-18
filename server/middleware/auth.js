const User = require('../models/User');
const AppError = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/tokens');

/**
 * Extracts Bearer token from Authorization header, verifies JWT,
 * and attaches the active user to req.user.
 */
async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token missing');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (_err) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired access token');
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'User account not found');
    }

    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been disabled');
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
    };

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Restricts route access to users whose role is in `roles`.
 */
function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'Insufficient permissions'));
    }
    return next();
  };
}

/**
 * Helper to check resource ownership (or admin bypass).
 */
function assertOwnership(ownerId, user) {
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }
  if (user.role === 'admin') return;
  if (ownerId.toString() !== user.id.toString()) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this resource');
  }
}

module.exports = { authenticate, requireRole, assertOwnership };
