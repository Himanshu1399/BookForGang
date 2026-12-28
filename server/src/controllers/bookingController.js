import Booking from '../models/Booking.js';
import SeatClaim from '../models/SeatClaim.js';
import Show from '../models/Show.js';
import { cancelBooking, syncPendingBooking } from '../services/bookingService.js';

function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function createBooking(req, res, next) {
  try {
    const { showId } = req.body || {};
    if (!showId) {
      return next(createError(400, 'showId is required'));
    }

    const now = new Date();
    const claims = await SeatClaim.find({
      show: showId,
      user: req.user._id,
      status: 'held',
      expiresAt: { $gt: now },
    });

    if (claims.length === 0) {
      return next(createError(400, 'No active seat hold found for this show'));
    }

    const holdId = claims[0].holdId;
    const expiresAt = claims[0].expiresAt;

    const existingBooking = await Booking.findOne({ holdId });
    if (existingBooking) {
      return res.status(200).json({ booking: existingBooking, expiresAt });
    }

    const show = await Show.findById(showId);
    if (!show) {
      return next(createError(404, 'Show not found'));
    }

    const seats = claims.map((c) => c.seat);
    const amount = seats.length * show.price;

    const booking = await Booking.create({
      user: req.user._id,
      show: show._id,
      seats,
      amount,
      holdId,
      status: 'pending',
    });

    res.status(201).json({ booking, expiresAt });
  } catch (error) {
    next(error);
  }
}

export async function getBookingById(req, res, next) {
  try {
    const booking = await Booking.findById(req.params.id).populate({
      path: 'show',
      populate: [
        { path: 'movie', select: 'title duration' },
        { path: 'venue', select: 'name city' },
      ],
    });

    if (!booking) {
      return next(createError(404, 'Booking not found'));
    }

    if (String(booking.user) !== String(req.user._id)) {
      return next(createError(403, 'Forbidden'));
    }

    const activeHold = await SeatClaim.findOne({
      holdId: booking.holdId,
      status: 'held',
      expiresAt: { $gt: new Date() },
    }).select('expiresAt');

    res.status(200).json({
      booking,
      expiresAt: activeHold?.expiresAt || null,
      paymentMode: process.env.PAYMENT_MODE || 'mock',
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyBookings(req, res, next) {
  try {
    const pendingBookings = await Booking.find({
      user: req.user._id,
      status: 'pending',
    });

    if (pendingBookings.length > 0) {
      await Promise.all(pendingBookings.map((b) => syncPendingBooking(b)));
    }

    const bookings = await Booking.find({ user: req.user._id })
      .populate({
        path: 'show',
        populate: [
          { path: 'movie', select: 'title duration' },
          { path: 'venue', select: 'name city' },
        ],
      })
      .populate('gang', 'inviteCode')
      .sort({ createdAt: -1 })
      .lean();

    const now = new Date();
    const stillPendingHoldIds = bookings
      .filter((b) => b.status === 'pending' && !b.paymentExpiresAt)
      .map((b) => b.holdId);

    const activeHolds =
      stillPendingHoldIds.length > 0
        ? await SeatClaim.find({
            holdId: { $in: stillPendingHoldIds },
            status: 'held',
            expiresAt: { $gt: now },
          }).select('holdId expiresAt')
        : [];

    const holdExpiryMap = new Map(
      activeHolds.map((h) => [h.holdId, h.expiresAt])
    );

    const enriched = bookings.map((b) => ({
      ...b,
      expiresAt: b.paymentExpiresAt || holdExpiryMap.get(b.holdId) || null,
      gangInviteCode: b.gang?.inviteCode || null,
    }));

    res.status(200).json({ bookings: enriched });
  } catch (error) {
    next(error);
  }
}

export async function cancelUserBooking(req, res, next) {
  try {
    const booking = await cancelBooking(req.params.id, req.user._id);
    res.status(200).json({ booking });
  } catch (error) {
    next(error);
  }
}
