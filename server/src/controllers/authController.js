import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function formatUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    organizerRequest: user.organizerRequest || 'none',
  };
}

function setTokenCookie(res, userId) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }

  const token = jwt.sign({ id: userId }, secret, { expiresIn: '1d' });

  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: ONE_DAY_MS,
  });
}

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body || {};

    if (!name?.trim() || !email?.trim() || !password) {
      return next(createError(400, 'Name, email, and password are required'));
    }

    if (!EMAIL_REGEX.test(email.trim())) {
      return next(createError(400, 'Please provide a valid email'));
    }

    if (password.length < 6) {
      return next(createError(400, 'Password must be at least 6 characters'));
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return next(createError(409, 'Email already registered'));
    }

    // Explicitly omit role from req.body so new accounts always start as 'user'.
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
    });

    setTokenCookie(res, user._id);

    res.status(201).json({
      user: formatUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (!email?.trim() || !password) {
      return next(createError(400, 'Email and password are required'));
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user) {
      return next(createError(401, 'Invalid email or password'));
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return next(createError(401, 'Invalid email or password'));
    }

    setTokenCookie(res, user._id);

    res.status(200).json({
      user: formatUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function logout(req, res, next) {
  try {
    res.clearCookie('token', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });

    res.status(200).json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
}

export async function getMe(req, res, next) {
  try {
    res.status(200).json({
      user: formatUser(req.user),
    });
  } catch (error) {
    next(error);
  }
}

export async function requestOrganizer(req, res, next) {
  try {
    if (req.user.role !== 'user') {
      return next(createError(400, 'Only regular users can request organizer access'));
    }

    if (req.user.organizerRequest === 'pending') {
      return next(createError(409, 'Organizer request is already pending'));
    }

    req.user.organizerRequest = 'pending';
    await req.user.save();

    res.status(200).json({ user: formatUser(req.user) });
  } catch (error) {
    next(error);
  }
}

export async function getOrganizerRequests(req, res, next) {
  try {
    const requests = await User.find({ organizerRequest: 'pending' })
      .select('name email role organizerRequest createdAt')
      .sort({ createdAt: 1 });

    res.status(200).json({ requests });
  } catch (error) {
    next(error);
  }
}

export async function reviewOrganizerRequest(req, res, next) {
  try {
    const { action } = req.body || {};
    if (action !== 'approve' && action !== 'reject') {
      return next(createError(400, 'Action must be approve or reject'));
    }

    const user = await User.findById(req.params.userId);
    if (!user) {
      return next(createError(404, 'User not found'));
    }

    if (action === 'approve') {
      user.role = 'organizer';
      user.organizerRequest = 'approved';
    } else {
      if (user.role === 'organizer') {
        user.role = 'user';
      }
      user.organizerRequest = 'rejected';
    }

    await user.save();
    res.status(200).json({ user: formatUser(user) });
  } catch (error) {
    next(error);
  }
}
