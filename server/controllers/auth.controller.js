const bcrypt = require('bcryptjs');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const logger = require('../utils/logger');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  generateRandomToken,
  hashToken,
} = require('../utils/tokens');

const REFRESH_COOKIE_NAME = 'flowai_refresh_token';

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/api/auth',
  };
}

async function issueAuthSession(user, res) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  user.refreshTokenHash = hashToken(refreshToken);
  await user.save();

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());

  return { accessToken, refreshToken };
}

exports.register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const verificationToken = generateRandomToken();

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: 'user',
      emailVerified: false,
      emailVerificationTokenHash: hashToken(verificationToken),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${verificationToken}`;
    logger.info(
      { userId: user._id.toString(), email: user.email, verifyUrl, correlationId: req.correlationId },
      'Email verification link generated (dev mode)'
    );

    const { accessToken } = await issueAuthSession(user, res);

    res.status(201).json({
      user: user.toSafeJSON(),
      accessToken,
      ...(env.NODE_ENV === 'development' ? { devVerificationToken: verificationToken } : {}),
    });
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been disabled');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const { accessToken } = await issueAuthSession(user, res);

    res.status(200).json({
      user: user.toSafeJSON(),
      accessToken,
    });
  } catch (err) {
    next(err);
  }
};

exports.logout = async (req, res, next) => {
  try {
    const token = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
    if (token) {
      try {
        const payload = verifyRefreshToken(token);
        await User.findByIdAndUpdate(payload.sub, { $set: { refreshTokenHash: null } });
      } catch (_err) {
        // Ignore invalid/expired token on logout
      }
    }

    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    res.status(200).json({ message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
};

exports.refresh = async (req, res, next) => {
  try {
    const token = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
    if (!token) {
      throw new AppError(401, 'REFRESH_TOKEN_MISSING', 'Refresh token is required');
    }

    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch (_err) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired refresh token');
    }

    const user = await User.findById(payload.sub);
    if (!user || !user.isActive || user.refreshTokenHash !== hashToken(token)) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh session is no longer valid');
    }

    const { accessToken } = await issueAuthSession(user, res);

    res.status(200).json({
      user: user.toSafeJSON(),
      accessToken,
    });
  } catch (err) {
    next(err);
  }
};

exports.verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.body;
    const tokenHash = hashToken(token);

    const user = await User.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpires: { $gt: new Date() },
    });

    if (!user) {
      throw new AppError(400, 'INVALID_VERIFICATION_TOKEN', 'Verification link is invalid or expired');
    }

    user.emailVerified = true;
    user.emailVerificationTokenHash = null;
    user.emailVerificationExpires = null;
    await user.save();

    res.status(200).json({
      message: 'Email verified successfully',
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
};

exports.resendVerification = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    if (user.emailVerified) {
      return res.status(200).json({ message: 'Email is already verified' });
    }

    const verificationToken = generateRandomToken();
    user.emailVerificationTokenHash = hashToken(verificationToken);
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();

    const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${verificationToken}`;
    logger.info(
      { userId: user._id.toString(), email: user.email, verifyUrl, correlationId: req.correlationId },
      'Verification link re-sent (dev mode)'
    );

    res.status(200).json({
      message: 'Verification email sent',
      ...(env.NODE_ENV === 'development' ? { devVerificationToken: verificationToken } : {}),
    });
  } catch (err) {
    next(err);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() });

    let devResetToken;
    if (user && user.isActive) {
      const resetToken = generateRandomToken();
      user.passwordResetTokenHash = hashToken(resetToken);
      user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
      await user.save();

      const resetUrl = `${env.CLIENT_URL}/reset-password?token=${resetToken}`;
      logger.info(
        { userId: user._id.toString(), email: user.email, resetUrl, correlationId: req.correlationId },
        'Password reset link generated (dev mode)'
      );
      if (env.NODE_ENV === 'development') {
        devResetToken = resetToken;
      }
    }

    // Always return 200 to avoid leaking registered emails
    res.status(200).json({
      message: 'If an account exists for that email, a password reset link has been sent.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  } catch (err) {
    next(err);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    const tokenHash = hashToken(token);

    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpires: { $gt: new Date() },
    });

    if (!user) {
      throw new AppError(400, 'INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
    }

    user.passwordHash = await bcrypt.hash(password, 12);
    user.passwordResetTokenHash = null;
    user.passwordResetExpires = null;
    user.refreshTokenHash = null;
    await user.save();

    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    res.status(200).json({ message: 'Password has been reset successfully' });
  } catch (err) {
    next(err);
  }
};

exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    res.status(200).json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
};

exports.updateMe = async (req, res, next) => {
  try {
    const { name, currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user.id);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    if (name) {
      user.name = name;
    }

    if (newPassword) {
      if (!currentPassword) {
        throw new AppError(400, 'CURRENT_PASSWORD_REQUIRED', 'Current password is required to set a new password');
      }
      const valid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!valid) {
        throw new AppError(400, 'INVALID_PASSWORD', 'Current password is incorrect');
      }
      user.passwordHash = await bcrypt.hash(newPassword, 12);
    }

    await user.save();
    res.status(200).json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
};
