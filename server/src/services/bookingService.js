import Booking from '../models/Booking.js';
import SeatClaim from '../models/SeatClaim.js';
import { refundTurrantPePayment } from './turrantpeService.js';

export async function confirmBooking(bookingId, result, paymentRef = '') {
  // Atomically claim the pending booking so concurrent payment calls cannot run twice.
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, status: 'pending' },
    { status: 'processing' },
    { new: true }
  );

  if (!booking) {
    return null;
  }

  if (result === 'success') {
    const now = new Date();
    const updateResult = await SeatClaim.updateMany(
      {
        holdId: booking.holdId,
        status: 'held',
        expiresAt: { $gt: now },
      },
      {
        $set: { status: 'booked' },
        $unset: { expiresAt: '' },
      }
    );

    if (updateResult.modifiedCount !== booking.seats.length) {
      await SeatClaim.deleteMany({ holdId: booking.holdId });
      booking.status = 'refund_required';
      booking.paymentRef = paymentRef;
      await booking.save();

      if (process.env.PAYMENT_MODE === 'turrantpe') {
        try {
          await refundTurrantPePayment(String(booking._id));
        } catch (err) {
          console.error('TurrantPe refund error:', err.message);
        }
      }

      return booking;
    }

    booking.status = 'confirmed';
    booking.paymentRef = paymentRef;
    await booking.save();
    return booking;
  }

  booking.status = 'failed';
  booking.paymentRef = paymentRef;
  await booking.save();
  await SeatClaim.deleteMany({ holdId: booking.holdId, status: 'held' });

  return booking;
}
