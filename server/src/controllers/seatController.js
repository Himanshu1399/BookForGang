import crypto from 'crypto';
import Show from '../models/Show.js';
import SeatClaim from '../models/SeatClaim.js';
import Booking from '../models/Booking.js';

const HOLD_DURATION_MS = 5 * 60 * 1000;

async function findActivePendingBooking(userId, showId, now) {
  const pending = await Booking.findOne({
    user: userId,
    show: showId,
    status: 'pending',
  })
    .sort({ createdAt: -1 })
    .select('_id holdId checkoutUrl');

  if (!pending) return null;

  const hasActiveHold = await SeatClaim.exists({
    holdId: pending.holdId,
    status: 'held',
    expiresAt: { $gt: now },
  });

  return hasActiveHold ? pending : null;
}

function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export function validateSeats(rawSeats, rows, seatsPerRow, minSeats = 1, maxSeats = 6) {
  if (!Array.isArray(rawSeats) || rawSeats.length < minSeats || rawSeats.length > maxSeats) {
    return { error: `Please select between ${minSeats} and ${maxSeats} seats` };
  }

  const normalized = rawSeats.map((s) => String(s).trim().toUpperCase());

  if (new Set(normalized).size !== normalized.length) {
    return { error: 'Duplicate seats are not allowed' };
  }

  for (const seat of normalized) {
    const match = /^([A-Z])(\d+)$/.exec(seat);
    if (!match) {
      return { error: `Invalid seat format: ${seat}` };
    }

    const rowNumber = match[1].charCodeAt(0) - 64;
    const seatNumber = Number(match[2]);

    if (rowNumber < 1 || rowNumber > rows || seatNumber < 1 || seatNumber > seatsPerRow) {
      return { error: `Seat out of venue bounds: ${seat}` };
    }
  }

  return { seats: normalized };
}

export async function getShowSeats(req, res, next) {
  try {
    const show = await Show.findById(req.params.id)
      .populate('venue', 'name city rows seatsPerRow')
      .populate('movie', 'title duration');

    if (!show) {
      return next(createError(404, 'Show not found'));
    }

    const now = new Date();
    const activeClaims = await SeatClaim.find({
      show: show._id,
      $or: [
        { status: 'booked' },
        { status: 'held', expiresAt: { $gt: now } },
      ],
    }).select('seat user holdId status expiresAt gang');

    const currentUserId = req.user ? String(req.user._id) : null;
    const myHoldClaims = currentUserId
      ? activeClaims.filter(
          (c) => !c.gang && c.status === 'held' && String(c.user) === currentUserId
        )
      : [];

    const unavailableSeats = activeClaims
      .filter(
        (c) =>
          !currentUserId ||
          Boolean(c.gang) ||
          c.status !== 'held' ||
          String(c.user) !== currentUserId
      )
      .map((c) => c.seat);

    const myHold =
      myHoldClaims.length > 0
        ? {
            holdId: myHoldClaims[0].holdId,
            expiresAt: myHoldClaims[0].expiresAt,
            seats: myHoldClaims.map((c) => c.seat),
          }
        : null;

    const pendingBooking = currentUserId
      ? await findActivePendingBooking(currentUserId, show._id, now)
      : null;

    res.status(200).json({
      show,
      layout: {
        rows: show.venue.rows,
        seatsPerRow: show.venue.seatsPerRow,
      },
      unavailableSeats,
      myHold,
      pendingBooking: pendingBooking
        ? { _id: pendingBooking._id, checkoutUrl: pendingBooking.checkoutUrl }
        : null,
    });
  } catch (error) {
    next(error);
  }
}

export async function holdSeats(req, res, next) {
  try {
    const show = await Show.findById(req.params.id).populate('venue', 'rows seatsPerRow');
    if (!show) {
      return next(createError(404, 'Show not found'));
    }

    const now = new Date();
    if (show.startTime <= now) {
      return next(createError(400, 'Cannot hold seats for a past show'));
    }

    const { seats, error } = validateSeats(
      req.body?.seats,
      show.venue.rows,
      show.venue.seatsPerRow
    );
    if (error) {
      return next(createError(400, error));
    }

    const existingPending = await findActivePendingBooking(req.user._id, show._id, now);
    if (existingPending) {
      return res.status(409).json({
        status: 'error',
        message: 'You already have a pending booking for this show',
        pendingBookingId: existingPending._id,
        checkoutUrl: existingPending.checkoutUrl,
      });
    }

    // Clean up expired non-gang holds first; never touch booked seats or gang seats.
    await SeatClaim.deleteMany({
      show: show._id,
      gang: null,
      status: 'held',
      expiresAt: { $lte: now },
    });

    // Preserve existing active holds so a failed update (409) never drops already-held seats.
    const existingClaims = await SeatClaim.find({
      show: show._id,
      user: req.user._id,
      gang: null,
      status: 'held',
      expiresAt: { $gt: now },
    }).select('seat holdId expiresAt');

    const existingSeats = existingClaims.map((c) => c.seat);
    const seatsToAdd = seats.filter((s) => !existingSeats.includes(s));
    const seatsToRemove = existingSeats.filter((s) => !seats.includes(s));

    const expiresAt =
      existingClaims.length > 0
        ? existingClaims[0].expiresAt
        : new Date(Date.now() + HOLD_DURATION_MS);

    const insertHoldId = crypto.randomUUID();

    if (seatsToAdd.length > 0) {
      const newClaims = seatsToAdd.map((seat) => ({
        show: show._id,
        seat,
        user: req.user._id,
        holdId: insertHoldId,
        status: 'held',
        expiresAt,
      }));

      try {
        await SeatClaim.insertMany(newClaims, { ordered: true });
      } catch {
        // Roll back only the newly attempted seats so existing held seats stay intact.
        await SeatClaim.deleteMany({ holdId: insertHoldId });

        const taken = await SeatClaim.find({
          show: show._id,
          seat: { $in: seatsToAdd },
          $or: [
            { status: 'booked' },
            { status: 'held', expiresAt: { $gt: now } },
          ],
        }).select('seat');

        const takenSeats = taken.map((c) => c.seat);
        const msg =
          takenSeats.length === 1
            ? `Seat ${takenSeats[0]} is no longer available`
            : takenSeats.length > 1
              ? `Seats ${takenSeats.join(', ')} are no longer available`
              : 'Selected seats are no longer available';

        return next(createError(409, msg));
      }
    }

    const finalHoldId = existingClaims[0]?.holdId || insertHoldId;

    if (existingClaims.length > 0 && seatsToAdd.length > 0) {
      await SeatClaim.updateMany({ holdId: insertHoldId }, { holdId: finalHoldId });
    }

    if (seatsToRemove.length > 0) {
      await SeatClaim.deleteMany({
        show: show._id,
        user: req.user._id,
        gang: null,
        status: 'held',
        seat: { $in: seatsToRemove },
      });
    }

    res.status(201).json({
      holdId: finalHoldId,
      expiresAt,
      seats,
    });
  } catch (error) {
    next(error);
  }
}

export async function releaseHold(req, res, next) {
  try {
    await SeatClaim.deleteMany({
      show: req.params.id,
      user: req.user._id,
      gang: null,
      status: 'held',
    });

    res.status(200).json({ message: 'Hold released' });
  } catch (error) {
    next(error);
  }
}
