import crypto from 'crypto';
import Booking from '../models/Booking.js';
import SeatClaim from '../models/SeatClaim.js';
import {
  getTurrantPePaymentStatus,
  refundTurrantPePayment,
} from './turrantpeService.js';

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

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
    if (!booking.ticketCode) {
      booking.ticketCode = `TKT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    }
    await booking.save();
    return booking;
  }

  booking.status = 'failed';
  booking.paymentRef = paymentRef;
  await booking.save();
  await SeatClaim.deleteMany({ holdId: booking.holdId, status: 'held' });

  return booking;
}

export async function cancelBooking(bookingId, userId) {
  const existing = await Booking.findById(bookingId).populate('show', 'startTime');
  if (!existing) {
    throw createError(404, 'Booking not found');
  }

  if (String(existing.user) !== String(userId)) {
    throw createError(403, 'Forbidden: not your booking');
  }

  if (existing.status === 'cancelled') {
    throw createError(409, 'Booking is already cancelled');
  }

  if (existing.status !== 'confirmed') {
    throw createError(409, 'Only confirmed bookings can be cancelled');
  }

  if (!existing.show || existing.show.startTime.getTime() - Date.now() < TWO_HOURS_MS) {
    throw createError(400, 'Bookings can only be cancelled at least 2 hours before the show');
  }

  // Atomically transition confirmed -> cancelling so duplicate cancel requests cannot double-refund.
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, user: userId, status: 'confirmed' },
    { status: 'cancelling' },
    { new: true }
  );

  if (!booking) {
    throw createError(409, 'Booking is already being cancelled');
  }

  if (process.env.PAYMENT_MODE === 'turrantpe') {
    try {
      await refundTurrantPePayment(String(booking._id));
    } catch (err) {
      const alreadyRefunded =
        err.statusCode === 409 && /already.*refunded/i.test(err.message);

      if (!alreadyRefunded) {
        // Restore confirmed status so seats remain held and the user can retry.
        await Booking.findByIdAndUpdate(booking._id, { status: 'confirmed' });
        throw err;
      }
    }
  }

  booking.status = 'cancelled';
  await booking.save();
  await SeatClaim.deleteMany({ holdId: booking.holdId });

  return booking;
}

export async function syncPendingBooking(booking) {
  if (
    !booking ||
    booking.status !== 'pending' ||
    process.env.PAYMENT_MODE !== 'turrantpe' ||
    !booking.paymentRef
  ) {
    return booking;
  }

  try {
    const { paymentRequest } = await getTurrantPePaymentStatus(String(booking._id));

    if (paymentRequest?.status === 'PAID') {
      const confirmed = await confirmBooking(
        booking._id,
        'success',
        paymentRequest.payment_id || paymentRequest.id || ''
      );
      return confirmed || (await Booking.findById(booking._id));
    }

    if (paymentRequest?.status === 'EXPIRED') {
      const expired = await Booking.findOneAndUpdate(
        { _id: booking._id, status: 'pending' },
        { status: 'expired' },
        { new: true }
      );
      await SeatClaim.deleteMany({ holdId: booking.holdId, status: 'held' });
      return expired || (await Booking.findById(booking._id));
    }

    return booking;
  } catch {
    // If TurrantPe cannot be reached, leave the booking unchanged.
    return booking;
  }
}
