import { Router } from 'express';
import {
  createBooking,
  getBookingById,
  getMyBookings,
  cancelUserBooking,
} from '../controllers/bookingController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/my', getMyBookings);
router.post('/', createBooking);
router.get('/:id', getBookingById);
router.post('/:id/cancel', cancelUserBooking);

export default router;
