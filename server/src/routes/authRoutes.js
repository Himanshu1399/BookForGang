import { Router } from 'express';
import {
  register,
  login,
  logout,
  getMe,
  requestOrganizer,
  getOrganizerRequests,
  reviewOrganizerRequest,
} from '../controllers/authController.js';
import { protect, allowRoles } from '../middleware/authMiddleware.js';
import { authLimiter } from '../middleware/rateLimiters.js';

const router = Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/logout', logout);
router.get('/me', protect, getMe);
router.post('/request-organizer', protect, requestOrganizer);
router.get('/organizer-requests', protect, allowRoles('admin'), getOrganizerRequests);
router.post('/organizer-requests/:userId', protect, allowRoles('admin'), reviewOrganizerRequest);

export default router;
