import { Router } from 'express';
import { getOrganizerDashboard } from '../controllers/organizerController.js';
import { protect, allowRoles } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/dashboard', protect, allowRoles('organizer', 'admin'), getOrganizerDashboard);

export default router;
