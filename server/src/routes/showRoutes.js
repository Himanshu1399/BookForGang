import { Router } from 'express';
import { createShow, updateShow, deleteShow } from '../controllers/showController.js';
import { getShowSeats, holdSeats, releaseHold } from '../controllers/seatController.js';
import { protect, optionalProtect, allowRoles } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/:id/seats', optionalProtect, getShowSeats);
router.post('/:id/hold', protect, holdSeats);
router.delete('/:id/hold', protect, releaseHold);

router.use(protect, allowRoles('organizer', 'admin'));

router.post('/', createShow);
router.put('/:id', updateShow);
router.delete('/:id', deleteShow);

export default router;
