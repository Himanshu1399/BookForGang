import { Router } from 'express';
import {
  processMockPayment,
  createTurrantPeCheckout,
  handleTurrantPeWebhook,
  syncTurrantPeStatus,
} from '../controllers/paymentController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/webhook', handleTurrantPeWebhook);
router.post('/mock/:bookingId', protect, processMockPayment);
router.post('/turrantpe/:bookingId', protect, createTurrantPeCheckout);
router.get('/turrantpe/:bookingId/status', protect, syncTurrantPeStatus);

export default router;
