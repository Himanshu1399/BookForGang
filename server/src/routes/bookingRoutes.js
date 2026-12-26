import { Router } from 'express';
import { createBooking, getBookingById } from '../controllers/bookingController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.post('/', createBooking);
router.get('/:id', getBookingById);

export default router;
