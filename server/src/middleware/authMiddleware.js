import jwt from 'jsonwebtoken';
import User from '../models/User.js';

function unauthorizedError(message) {
  const err = new Error(message);
  err.statusCode = 401;
  return err;
}

async function getUserFromToken(req) {
  const token = req.cookies?.token;
  if (!token) return null;

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }

  const decoded = jwt.verify(token, secret);
  return User.findById(decoded.id);
}

export async function protect(req, res, next) {
  try {
    if (!req.cookies?.token) {
      return next(unauthorizedError('Not authorized, no token'));
    }

    let user;
    try {
      user = await getUserFromToken(req);
    } catch {
      return next(unauthorizedError('Not authorized, invalid token'));
    }

    if (!user) {
      return next(unauthorizedError('Not authorized, user not found'));
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export async function optionalProtect(req, res, next) {
  try {
    req.user = await getUserFromToken(req);
  } catch {
    req.user = null;
  }
  next();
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
