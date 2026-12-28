import { Router } from 'express';
import {
  createGang,
  getGangByInvite,
  payGangShares,
  mockPayGangBooking,
  getGangTicket,
  cancelGangBooking,
  releaseGangReservation,
} from '../controllers/gangController.js';
import { protect, optionalProtect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/', protect, createGang);
router.get('/:inviteCode', optionalProtect, getGangByInvite);
router.post('/:inviteCode/pay', optionalProtect, payGangShares);
router.post('/:inviteCode/mock-pay/:bookingId', mockPayGangBooking);
router.post('/:inviteCode/release/:bookingId', releaseGangReservation);
router.get('/:inviteCode/ticket', getGangTicket);
router.post('/:inviteCode/cancel', protect, cancelGangBooking);

export default router;
