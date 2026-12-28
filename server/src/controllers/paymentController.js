import crypto from 'crypto';
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import SeatClaim from '../models/SeatClaim.js';
import { confirmBooking, syncPendingBooking } from '../services/bookingService.js';
import {
  createTurrantPePayment,
  refundTurrantPePayment,
} from '../services/turrantpeService.js';

function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function processMockPayment(req, res, next) {
  try {
    if (
      process.env.PAYMENT_MODE !== 'mock' ||
      process.env.NODE_ENV === 'production'
    ) {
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

export async function createTurrantPeCheckout(req, res, next) {
  try {
    if (process.env.PAYMENT_MODE !== 'turrantpe') {
      return next(createError(403, 'TurrantPe payments are disabled'));
    }

    const booking = await Booking.findById(req.params.bookingId);
    if (!booking) {
      return next(createError(404, 'Booking not found'));
    }

    if (String(booking.user) !== String(req.user._id)) {
      return next(createError(403, 'Forbidden: not your booking'));
    }

    if (booking.status !== 'pending') {
      return next(createError(409, 'Booking is already being processed or completed'));
    }

    if (
      booking.checkoutUrl &&
      booking.paymentExpiresAt &&
      booking.paymentExpiresAt > new Date()
    ) {
      return res.status(200).json({
        checkoutUrl: booking.checkoutUrl,
        paymentExpiresAt: booking.paymentExpiresAt,
      });
    }

    const activeHold = await SeatClaim.findOne({
      holdId: booking.holdId,
      status: 'held',
      expiresAt: { $gt: new Date() },
    }).select('expiresAt');

    if (!activeHold) {
      return next(createError(400, 'Seat hold has expired'));
    }

    const expiresInSeconds = Math.max(
      1,
      Math.floor((activeHold.expiresAt.getTime() - Date.now()) / 1000)
    );
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5174';

    const data = await createTurrantPePayment({
      orderId: String(booking._id),
      amountPaise: Math.round(booking.amount * 100),
      expiresInSeconds,
      redirectUrl: `${clientUrl}/bookings/${booking._id}`,
      note: `Booking ${booking._id}`,
    });

    booking.paymentRef = data.paymentRequest?.id || booking.paymentRef;
    booking.checkoutUrl = data.checkoutUrl || '';
    booking.paymentExpiresAt = data.paymentRequest?.expires_at
      ? new Date(data.paymentRequest.expires_at)
      : activeHold.expiresAt;
    await booking.save();

    res.status(200).json({
      checkoutUrl: booking.checkoutUrl,
      paymentExpiresAt: booking.paymentExpiresAt,
      paymentRequest: data.paymentRequest,
    });
  } catch (error) {
    next(error);
  }
}

export async function handleTurrantPeWebhook(req, res, next) {
  try {
    const timestamp = req.headers['x-turrantpe-timestamp'];
    const signature = req.headers['x-turrantpe-signature'];
    const secret = process.env.TURRANTPE_WEBHOOK_SECRET;

    if (!secret) {
      return next(new Error('TURRANTPE_WEBHOOK_SECRET is not configured'));
    }

    if (!timestamp || !signature || typeof signature !== 'string') {
      return next(createError(401, 'Missing webhook signature headers'));
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${req.rawBody || ''}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expected, 'utf8');
    const receivedBuf = Buffer.from(signature, 'utf8');

    if (
      expectedBuf.length !== receivedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, receivedBuf)
    ) {
      return next(createError(401, 'Invalid webhook signature'));
    }

    const { type, data = {} } = req.body || {};
    if (type !== 'payment.succeeded' && type !== 'payment.refunded') {
      return res.status(200).json({ received: true });
    }

    if (!data.orderId || !mongoose.Types.ObjectId.isValid(data.orderId)) {
      return next(createError(400, 'Invalid webhook orderId'));
    }

    const booking = await Booking.findById(data.orderId);
    if (!booking) {
      return next(createError(404, 'Booking not found'));
    }

    if (Number(data.amountPaise) !== Math.round(booking.amount * 100)) {
      return next(createError(400, 'Webhook amount mismatch'));
    }

    if (type === 'payment.succeeded') {
      if (booking.status === 'expired') {
        booking.status = 'refund_required';
        booking.paymentRef = data.paymentId || data.paymentRequestId || booking.paymentRef;
        await booking.save();

        try {
          await refundTurrantPePayment(String(booking._id));
        } catch (err) {
          console.error('Expired booking refund error:', err.message);
        }

        return res.status(200).json({ received: true, status: 'refund_required' });
      }

      // Duplicate webhooks are harmless once the booking is no longer pending.
      if (booking.status !== 'pending') {
        return res.status(200).json({ received: true, status: booking.status });
      }

      await confirmBooking(
        booking._id,
        'success',
        data.paymentId || data.paymentRequestId || ''
      );
      return res.status(200).json({ received: true });
    }

    // Handle payment.refunded idempotently: if already cancelled, do nothing.
    if (booking.status === 'cancelled') {
      return res.status(200).json({ received: true, status: booking.status });
    }

    if (
      booking.status === 'confirmed' ||
      booking.status === 'cancelling' ||
      booking.status === 'refund_required'
    ) {
      booking.status = 'cancelled';
      await booking.save();
      await SeatClaim.deleteMany({ holdId: booking.holdId });
    }

    res.status(200).json({ received: true });
  } catch (error) {
    next(error);
  }
}

export async function syncTurrantPeStatus(req, res, next) {
  try {
    const booking = await Booking.findById(req.params.bookingId);
    if (!booking) {
      return next(createError(404, 'Booking not found'));
    }

    if (String(booking.user) !== String(req.user._id)) {
      return next(createError(403, 'Forbidden: not your booking'));
    }

    if (booking.status === 'pending') {
      await syncPendingBooking(booking);
    }

    const updated = await Booking.findById(booking._id).populate({
      path: 'show',
      populate: [
        { path: 'movie', select: 'title duration' },
        { path: 'venue', select: 'name city' },
      ],
    });

    res.status(200).json({ booking: updated });
  } catch (error) {
    next(error);
  }
}
