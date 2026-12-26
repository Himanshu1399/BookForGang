import Booking from '../models/Booking.js';
import { confirmBooking } from '../services/bookingService.js';

function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function processMockPayment(req, res, next) {
  try {
    if (process.env.PAYMENT_MODE !== 'mock') {
      return next(createError(403, 'Mock payments are disabled'));
    }

    const { result } = req.body || {};
    if (result !== 'success' && result !== 'failure') {
      return next(createError(400, 'Result must be success or failure'));
    }

    const booking = await Booking.findById(req.params.bookingId);
    if (!booking) {
      return next(createError(404, 'Booking not found'));
    }

    if (String(booking.user) !== String(req.user._id)) {
      return next(createError(403, 'Forbidden: not your booking'));
    }

    const paymentRef = `MOCK-${Date.now()}`;
    const updatedBooking = await confirmBooking(booking._id, result, paymentRef);

    if (!updatedBooking) {
      return next(createError(409, 'Booking is already being processed or completed'));
    }

    res.status(200).json({ booking: updatedBooking });
  } catch (error) {
    next(error);
  }
}
