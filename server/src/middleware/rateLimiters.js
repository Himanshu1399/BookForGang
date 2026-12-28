import { rateLimit } from 'express-rate-limit';

function createLimiter(maxRequests, message) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    message: { status: 'error', message },
  });
}

export const authLimiter = createLimiter(
  20,
  'Too many authentication attempts, please try again later'
);

export const publicPayLimiter = createLimiter(
  30,
  'Too many payment requests, please try again later'
);
