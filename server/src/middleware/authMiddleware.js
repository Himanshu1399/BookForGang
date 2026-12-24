import jwt from 'jsonwebtoken';
import User from '../models/User.js';

function unauthorizedError(message) {
  const err = new Error(message);
  err.statusCode = 401;
  return err;
}

export async function protect(req, res, next) {
  try {
    const token = req.cookies?.token;

    if (!token) {
      return next(unauthorizedError('Not authorized, no token'));
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return next(new Error('JWT_SECRET is not configured'));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, secret);
    } catch {
      return next(unauthorizedError('Not authorized, invalid token'));
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return next(unauthorizedError('Not authorized, user not found'));
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      const err = new Error('Forbidden: insufficient permissions');
      err.statusCode = 403;
      return next(err);
    }

    next();
  };
}
