import { Router } from 'express';
import { processMockPayment } from '../controllers/paymentController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/mock/:bookingId', protect, processMockPayment);

export default router;
