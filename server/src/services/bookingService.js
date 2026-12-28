import crypto from 'crypto';
import Booking from '../models/Booking.js';
import SeatClaim from '../models/SeatClaim.js';
import Gang from '../models/Gang.js';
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

async function triggerRefundIfTurrantPe(bookingId) {
  if (process.env.PAYMENT_MODE !== 'turrantpe') return;

  try {
    await refundTurrantPePayment(String(bookingId));
  } catch (err) {
    console.error('TurrantPe refund error:', err.message);
  }
}

async function releaseOrReopenHeldSeats(holdId) {
  const claim = await SeatClaim.findOne({ holdId, status: 'held' }).select('gang');
  if (!claim) return;

  if (claim.gang) {
    const gang = await Gang.findById(claim.gang).select('status expiresAt');
    // Reopen shares for the gang if it is still active and before its deadline.
    if (gang && gang.status === 'active' && gang.expiresAt > new Date()) {
      await SeatClaim.updateMany(
        { holdId, status: 'held', gang: gang._id },
        {
          $set: {
            holdId: `gang_${gang._id}`,
            payerName: '',
            reservationExpiresAt: null,
            expiresAt: gang.expiresAt,
          },
        }
      );
      return;
    }
  }

  await SeatClaim.deleteMany({ holdId, status: 'held' });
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
    // If the gang was cancelled while payment was in flight, refund immediately.
    if (booking.gang) {
      const gang = await Gang.findById(booking.gang).select('status');
      if (gang && (gang.status === 'cancelling' || gang.status === 'cancelled')) {
        await SeatClaim.deleteMany({ holdId: booking.holdId, status: 'held' });
        booking.status = 'refund_required';
        booking.paymentRef = paymentRef;
        await booking.save();
        await triggerRefundIfTurrantPe(booking._id);
        return booking;
      }
    }

    const now = new Date();
    const updateResult = await SeatClaim.updateMany(
      {
        holdId: booking.holdId,
        status: 'held',
        expiresAt: { $gt: now },
      },
      {
        $set: { status: 'booked' },
        $unset: { expiresAt: '', reservationExpiresAt: '' },
      }
    );

    if (updateResult.modifiedCount !== booking.seats.length) {
      await SeatClaim.deleteMany({ holdId: booking.holdId });
      booking.status = 'refund_required';
      booking.paymentRef = paymentRef;
      await booking.save();
      await triggerRefundIfTurrantPe(booking._id);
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
  await releaseOrReopenHeldSeats(booking.holdId);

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
      await releaseOrReopenHeldSeats(booking.holdId);
      return expired || (await Booking.findById(booking._id));
    }

    return booking;
  } catch {
    return booking;
  }
}
