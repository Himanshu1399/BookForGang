import crypto from 'crypto';
import Gang from '../models/Gang.js';
import Show from '../models/Show.js';
import SeatClaim from '../models/SeatClaim.js';
import Booking from '../models/Booking.js';
import { validateSeats } from './seatController.js';
import { confirmBooking, syncPendingBooking } from '../services/bookingService.js';
import {
  createTurrantPePayment,
  refundTurrantPePayment,
} from '../services/turrantpeService.js';

const GANG_HOLD_MS = 15 * 60 * 1000;
const PAYER_HOLD_MS = 5 * 60 * 1000;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function keysMatch(expected, received) {
  if (!expected || !received || typeof received !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(received, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function syncAndReclaimGang(gang, now) {
  const pendingBookings = await Booking.find({
    gang: gang._id,
    status: 'pending',
  });

  for (const b of pendingBookings) {
    if (process.env.PAYMENT_MODE === 'turrantpe' && b.paymentRef) {
      await syncPendingBooking(b);
    }

    const fresh = await Booking.findById(b._id);
    if (
      fresh &&
      fresh.status === 'pending' &&
      fresh.paymentExpiresAt &&
      fresh.paymentExpiresAt <= now
    ) {
      fresh.status = 'expired';
      await fresh.save();

      if (gang.status === 'active' && gang.expiresAt > now) {
        await SeatClaim.updateMany(
          { holdId: fresh.holdId, status: 'held', gang: gang._id },
          {
            $set: {
              holdId: `gang_${gang._id}`,
              payerName: '',
              reservationExpiresAt: null,
              expiresAt: gang.expiresAt,
            },
          }
        );
      } else {
        await SeatClaim.deleteMany({ holdId: fresh.holdId, status: 'held' });
      }
    }
  }

  if (gang.status === 'active' && gang.expiresAt <= now) {
    gang.status = 'expired';
    await gang.save();
    await SeatClaim.deleteMany({ gang: gang._id, status: 'held' });
  }
}

export async function createGang(req, res, next) {
  try {
    const { showId, seats: rawSeats } = req.body || {};
    if (!showId) {
      return next(createError(400, 'showId is required'));
    }

    const show = await Show.findById(showId).populate('venue', 'rows seatsPerRow');
    if (!show) {
      return next(createError(404, 'Show not found'));
    }

    const now = new Date();
    if (show.startTime.getTime() - now.getTime() <= GANG_HOLD_MS) {
      return next(
        createError(
          400,
          'Gang booking is only available for shows starting more than 15 minutes from now'
        )
      );
    }

    const { seats, error } = validateSeats(
      rawSeats,
      show.venue.rows,
      show.venue.seatsPerRow,
      2,
      6
    );
    if (error) {
      return next(createError(400, error));
    }

    await SeatClaim.deleteMany({
      show: show._id,
      gang: null,
      status: 'held',
      expiresAt: { $lte: now },
    });

    const inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    const ticketCode = `GANG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const ticketKey = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(now.getTime() + GANG_HOLD_MS);

    const gang = await Gang.create({
      show: show._id,
      leader: req.user._id,
      seats,
      inviteCode,
      ticketCode,
      ticketKey,
      status: 'active',
      expiresAt,
    });

    const claims = seats.map((seat) => ({
      show: show._id,
      seat,
      user: req.user._id,
      holdId: `gang_${gang._id}`,
      status: 'held',
      expiresAt,
      gang: gang._id,
    }));

    try {
      await SeatClaim.insertMany(claims, { ordered: true });
    } catch {
      await Promise.all([
        SeatClaim.deleteMany({ gang: gang._id }),
        Gang.findByIdAndDelete(gang._id),
      ]);

      const taken = await SeatClaim.find({
        show: show._id,
        seat: { $in: seats },
        $or: [{ status: 'booked' }, { status: 'held', expiresAt: { $gt: now } }],
      }).select('seat');

      const takenSeats = taken.map((c) => c.seat);
      const msg =
        takenSeats.length > 0
          ? `Seats ${takenSeats.join(', ')} are no longer available`
          : 'One or more selected seats are no longer available';
      return next(createError(409, msg));
    }

    res.status(201).json({ gang });
  } catch (error) {
    next(error);
  }
}

export async function getGangByInvite(req, res, next) {
  try {
    const inviteCode = req.params.inviteCode.trim().toUpperCase();
    const gang = await Gang.findOne({ inviteCode }).populate({
      path: 'show',
      populate: [
        { path: 'movie', select: 'title duration' },
        { path: 'venue', select: 'name city' },
      ],
    });

    if (!gang) {
      return next(createError(404, 'Gang not found'));
    }

    const now = new Date();
    await syncAndReclaimGang(gang, now);

    const [claims, confirmedBookings] = await Promise.all([
      SeatClaim.find({ gang: gang._id }),
      Booking.find({ gang: gang._id, status: 'confirmed' })
        .select('payerName seats')
        .sort({ createdAt: 1 }),
    ]);

    const sharesPaid = claims.filter((c) => c.status === 'booked').length;
    const sharesOpen = claims.filter(
      (c) => c.status === 'held' && c.holdId === `gang_${gang._id}`
    ).length;

    const isLeader = Boolean(
      req.user && String(gang.leader) === String(req.user._id)
    );

    res.status(200).json({
      gang: {
        _id: gang._id,
        inviteCode: gang.inviteCode,
        status: gang.status,
        expiresAt: gang.expiresAt,
        show: gang.show,
        seats: gang.seats,
        pricePerShare: gang.show?.price || 0,
        totalShares: gang.seats.length,
        sharesPaid,
        sharesLeft: gang.seats.length - sharesPaid,
        sharesAvailableNow: sharesOpen,
        payers: confirmedBookings.map((b) => ({
          payerName: b.payerName,
          shares: b.seats.length,
        })),
        isLeader,
        ticketKey: isLeader ? gang.ticketKey : null,
      },
      paymentMode: process.env.PAYMENT_MODE || 'mock',
    });
  } catch (error) {
    next(error);
  }
}

export async function payGangShares(req, res, next) {
  try {
    const inviteCode = req.params.inviteCode.trim().toUpperCase();
    const { payerName, shares } = req.body || {};

    if (!payerName || typeof payerName !== 'string' || !payerName.trim()) {
      return next(createError(400, 'Payer name is required'));
    }
    if (payerName.trim().length > 80) {
      return next(createError(400, 'Payer name must be 80 characters or less'));
    }

    const shareCount = Number(shares);
    if (!Number.isInteger(shareCount) || shareCount < 1) {
      return next(createError(400, 'Shares must be a positive whole number'));
    }

    const gang = await Gang.findOne({ inviteCode });
    if (!gang) {
      return next(createError(404, 'Gang not found'));
    }

    const now = new Date();
    await syncAndReclaimGang(gang, now);

    if (gang.status !== 'active' || gang.expiresAt <= now) {
      return next(createError(400, 'This gang booking is no longer accepting payments'));
    }

    const openClaims = await SeatClaim.find({
      gang: gang._id,
      holdId: `gang_${gang._id}`,
      status: 'held',
      expiresAt: { $gt: now },
    })
      .sort({ seat: 1 })
      .limit(shareCount)
      .select('_id');

    if (openClaims.length < shareCount) {
      return next(createError(409, 'Not enough open shares remaining'));
    }

    const show = await Show.findById(gang.show);
    if (!show) {
      return next(createError(404, 'Show not found'));
    }

    const holdId = crypto.randomUUID();
    const reservationExpiresAt = new Date(
      Math.min(now.getTime() + PAYER_HOLD_MS, gang.expiresAt.getTime())
    );
    const reservedSeats = [];

    // Reserve in sorted seat order so competing requests contend on the first seat instead of deadlocking.
    for (const candidate of openClaims) {
      const claimed = await SeatClaim.findOneAndUpdate(
        {
          _id: candidate._id,
          holdId: `gang_${gang._id}`,
          status: 'held',
          expiresAt: { $gt: now },
        },
        {
          $set: {
            holdId,
            payerName: payerName.trim(),
            reservationExpiresAt,
          },
        },
        { new: true }
      );

      if (!claimed) {
        await SeatClaim.updateMany(
          { holdId, status: 'held', gang: gang._id },
          {
            $set: {
              holdId: `gang_${gang._id}`,
              payerName: '',
              reservationExpiresAt: null,
            },
          }
        );
        return next(createError(409, 'Not enough open shares remaining'));
      }

      reservedSeats.push(claimed.seat);
    }

    const amount = reservedSeats.length * show.price;
    const releaseSecret = crypto.randomBytes(16).toString('hex');
    const booking = await Booking.create({
      user: req.user?._id || null,
      payerName: payerName.trim(),
      gang: gang._id,
      show: show._id,
      seats: reservedSeats,
      amount,
      holdId,
      status: 'pending',
      paymentExpiresAt: reservationExpiresAt,
      releaseSecret,
    });

    if (process.env.PAYMENT_MODE === 'turrantpe') {
      const expiresInSeconds = Math.max(
        1,
        Math.floor((reservationExpiresAt.getTime() - Date.now()) / 1000)
      );
      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5174';

      const data = await createTurrantPePayment({
        orderId: String(booking._id),
        amountPaise: Math.round(booking.amount * 100),
        expiresInSeconds,
        redirectUrl: `${clientUrl}/gang/${gang.inviteCode}/ticket?key=${gang.ticketKey}`,
        note: `Gang ${gang.inviteCode} (${reservedSeats.length} shares)`,
      });

      booking.paymentRef = data.paymentRequest?.id || '';
      booking.checkoutUrl = data.checkoutUrl || '';
      await booking.save();

      return res.status(201).json({
        booking,
        checkoutUrl: booking.checkoutUrl,
        releaseSecret,
      });
    }

    res.status(201).json({
      booking,
      checkoutUrl: null,
      releaseSecret,
    });
  } catch (error) {
    next(error);
  }
}

export async function mockPayGangBooking(req, res, next) {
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

    const inviteCode = req.params.inviteCode.trim().toUpperCase();
    const gang = await Gang.findOne({ inviteCode });
    if (!gang) {
      return next(createError(404, 'Gang not found'));
    }

    const booking = await Booking.findOne({
      _id: req.params.bookingId,
      gang: gang._id,
    });
    if (!booking) {
      return next(createError(404, 'Booking not found'));
    }

    const updated = await confirmBooking(
      booking._id,
      result,
      `MOCK-${Date.now()}`
    );
    if (!updated) {
      return next(createError(409, 'Booking is already processed'));
    }

    res.status(200).json({
      booking: updated,
      ticketKey: updated.status === 'confirmed' ? gang.ticketKey : null,
    });
  } catch (error) {
    next(error);
  }
}

export async function getGangTicket(req, res, next) {
  try {
    const inviteCode = req.params.inviteCode.trim().toUpperCase();
    const gang = await Gang.findOne({ inviteCode }).populate({
      path: 'show',
      populate: [
        { path: 'movie', select: 'title duration' },
        { path: 'venue', select: 'name city' },
      ],
    });

    if (!gang) {
      return next(createError(404, 'Gang not found'));
    }

    if (!keysMatch(gang.ticketKey, req.query.key)) {
      return next(createError(403, 'Invalid or missing ticket key'));
    }

    await syncAndReclaimGang(gang, new Date());

    const [bookedClaims, confirmedBookings] = await Promise.all([
      SeatClaim.find({ gang: gang._id, status: 'booked' }).select('seat'),
      Booking.find({ gang: gang._id, status: 'confirmed' }).select('payerName seats'),
    ]);

    res.status(200).json({
      ticket: {
        inviteCode: gang.inviteCode,
        status: gang.status,
        ticketCode: gang.ticketCode,
        show: gang.show,
        confirmedSeats: bookedClaims.map((c) => c.seat),
        sharesPaid: bookedClaims.length,
        totalShares: gang.seats.length,
        payers: confirmedBookings.map((b) => ({
          payerName: b.payerName,
          shares: b.seats.length,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelGangBooking(req, res, next) {
  try {
    const inviteCode = req.params.inviteCode.trim().toUpperCase();
    const gang = await Gang.findOne({ inviteCode }).populate('show', 'startTime');

    if (!gang) {
      return next(createError(404, 'Gang not found'));
    }

    if (String(gang.leader) !== String(req.user._id)) {
      return next(createError(403, 'Only the gang leader can cancel'));
    }

    if (gang.status === 'cancelled') {
      return next(createError(409, 'Gang booking is already cancelled'));
    }

    if (!gang.show || gang.show.startTime.getTime() - Date.now() < TWO_HOURS_MS) {
      return next(
        createError(400, 'Gang booking can only be cancelled at least 2 hours before the show')
      );
    }

    // Setting cancelling immediately blocks any new payments while refunds run.
    gang.status = 'cancelling';
    await gang.save();

    await Booking.updateMany(
      { gang: gang._id, status: 'pending' },
      { $set: { status: 'cancelled' } }
    );
    await SeatClaim.deleteMany({ gang: gang._id, status: 'held' });

    const confirmedBookings = await Booking.find({
      gang: gang._id,
      status: 'confirmed',
    });

    for (const booking of confirmedBookings) {
      if (process.env.PAYMENT_MODE === 'turrantpe') {
        try {
          await refundTurrantPePayment(String(booking._id));
        } catch (err) {
          const alreadyRefunded =
            err.statusCode === 409 && /already.*refunded/i.test(err.message);
          if (!alreadyRefunded) {
            return next(
              createError(
                502,
                'One or more refunds failed. Please retry cancellation.'
              )
            );
          }
        }
      }

      booking.status = 'cancelled';
      await booking.save();
      await SeatClaim.deleteMany({ holdId: booking.holdId });
    }

    await SeatClaim.deleteMany({ gang: gang._id });
    gang.status = 'cancelled';
    await gang.save();

    res.status(200).json({ gang });
  } catch (error) {
    next(error);
  }
}

export async function releaseGangReservation(req, res, next) {
  try {
    const inviteCode = req.params.inviteCode.trim().toUpperCase();
    const gang = await Gang.findOne({ inviteCode });
    if (!gang) {
      return next(createError(404, 'Gang not found'));
    }

    const booking = await Booking.findOne({
      _id: req.params.bookingId,
      gang: gang._id,
    }).select('+releaseSecret');
    if (!booking) {
      return next(createError(404, 'Reservation not found'));
    }

    if (!keysMatch(booking.releaseSecret, req.body?.releaseSecret)) {
      return next(createError(403, 'Invalid or missing release secret'));
    }

    if (process.env.PAYMENT_MODE === 'turrantpe' && booking.paymentRef) {
      await syncPendingBooking(booking);
    }

    const fresh = await Booking.findById(booking._id);
    if (!fresh || fresh.status !== 'pending') {
      return next(createError(409, 'Reservation is no longer pending'));
    }

    fresh.status = 'cancelled';
    await fresh.save();

    const now = new Date();
    if (gang.status === 'active' && gang.expiresAt > now) {
      await SeatClaim.updateMany(
        { holdId: fresh.holdId, status: 'held', gang: gang._id },
        {
          $set: {
            holdId: `gang_${gang._id}`,
            payerName: '',
            reservationExpiresAt: null,
            expiresAt: gang.expiresAt,
          },
        }
      );
    } else {
      await SeatClaim.deleteMany({ holdId: fresh.holdId, status: 'held' });
    }

    res.status(200).json({ message: 'Reservation released' });
  } catch (error) {
    next(error);
  }
}
