import Show from '../models/Show.js';
import Movie from '../models/Movie.js';
import Venue from '../models/Venue.js';
import Booking from '../models/Booking.js';
import SeatClaim from '../models/SeatClaim.js';
import { parseISTDateTime } from '../utils/istDate.js';

function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function canManageVenue(venue, user) {
  return user.role === 'admin' || String(venue.owner) === String(user._id);
}

async function hasBookingsOrActiveHolds(showId) {
  const now = new Date();
  const [hasBooking, hasActiveClaim] = await Promise.all([
    Booking.exists({ show: showId }),
    SeatClaim.exists({
      show: showId,
      $or: [{ status: 'booked' }, { status: 'held', expiresAt: { $gt: now } }],
    }),
  ]);

  return Boolean(hasBooking || hasActiveClaim);
}

async function hasOverlappingShow(venueId, newStart, durationMinutes, excludeShowId = null) {
  const newEnd = new Date(newStart.getTime() + durationMinutes * 60 * 1000);
  const query = { venue: venueId };

  if (excludeShowId) {
    query._id = { $ne: excludeShowId };
  }

  const existingShows = await Show.find(query).populate('movie', 'duration');

  return existingShows.some((existing) => {
    const existingStart = existing.startTime;
    const existingDuration = existing.movie?.duration || 0;
    const existingEnd = new Date(existingStart.getTime() + existingDuration * 60 * 1000);

    return newStart < existingEnd && newEnd > existingStart;
  });
}

export async function createShow(req, res, next) {
  try {
    const { movie, venue, startTime, price } = req.body || {};

    if (!movie || !venue || !startTime || price === undefined) {
      return next(createError(400, 'Movie, venue, startTime, and price are required'));
    }

    const parsedStart = parseISTDateTime(startTime);
    if (!parsedStart) {
      return next(createError(400, 'Invalid startTime'));
    }

    if (parsedStart <= new Date()) {
      return next(createError(400, 'Show startTime must be in the future'));
    }

    const numericPrice = Number(price);
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      return next(createError(400, 'Price cannot be negative'));
    }

    const [movieDoc, venueDoc] = await Promise.all([
      Movie.findById(movie),
      Venue.findById(venue),
    ]);

    if (!movieDoc) {
      return next(createError(404, 'Movie not found'));
    }
    if (!venueDoc) {
      return next(createError(404, 'Venue not found'));
    }

    if (!canManageVenue(venueDoc, req.user)) {
      return next(createError(403, 'Forbidden: not your venue'));
    }

    const overlaps = await hasOverlappingShow(venueDoc._id, parsedStart, movieDoc.duration);
    if (overlaps) {
      return next(createError(409, 'Show overlaps with an existing show in this venue'));
    }

    const show = await Show.create({
      movie: movieDoc._id,
      venue: venueDoc._id,
      startTime: parsedStart,
      price: numericPrice,
    });

    res.status(201).json({ show });
  } catch (error) {
    next(error);
  }
}

export async function updateShow(req, res, next) {
  try {
    const show = await Show.findById(req.params.id);
    if (!show) {
      return next(createError(404, 'Show not found'));
    }

    const currentVenue = await Venue.findById(show.venue);
    if (!currentVenue || !canManageVenue(currentVenue, req.user)) {
      return next(createError(403, 'Forbidden: not your show'));
    }

    if (await hasBookingsOrActiveHolds(show._id)) {
      return next(
        createError(409, 'Cannot edit a show that has bookings or active holds')
      );
    }

    const movieId = req.body?.movie ?? show.movie;
    const venueId = req.body?.venue ?? show.venue;
    const rawStart = req.body?.startTime ?? show.startTime;
    const rawPrice = req.body?.price ?? show.price;

    const parsedStart = parseISTDateTime(rawStart);
    if (!parsedStart) {
      return next(createError(400, 'Invalid startTime'));
    }

    if (parsedStart <= new Date()) {
      return next(createError(400, 'Show startTime must be in the future'));
    }

    const numericPrice = Number(rawPrice);
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      return next(createError(400, 'Price cannot be negative'));
    }

    const [movieDoc, venueDoc] = await Promise.all([
      Movie.findById(movieId),
      Venue.findById(venueId),
    ]);

    if (!movieDoc) {
      return next(createError(404, 'Movie not found'));
    }
    if (!venueDoc) {
      return next(createError(404, 'Venue not found'));
    }

    if (!canManageVenue(venueDoc, req.user)) {
      return next(createError(403, 'Forbidden: not your venue'));
    }

    const overlaps = await hasOverlappingShow(
      venueDoc._id,
      parsedStart,
      movieDoc.duration,
      show._id
    );
    if (overlaps) {
      return next(createError(409, 'Show overlaps with an existing show in this venue'));
    }

    show.movie = movieDoc._id;
    show.venue = venueDoc._id;
    show.startTime = parsedStart;
    show.price = numericPrice;
    await show.save();

    res.status(200).json({ show });
  } catch (error) {
    next(error);
  }
}

export async function deleteShow(req, res, next) {
  try {
    const show = await Show.findById(req.params.id);
    if (!show) {
      return next(createError(404, 'Show not found'));
    }

    const venueDoc = await Venue.findById(show.venue);
    if (!venueDoc || !canManageVenue(venueDoc, req.user)) {
      return next(createError(403, 'Forbidden: not your show'));
    }

    if (await hasBookingsOrActiveHolds(show._id)) {
      return next(
        createError(409, 'Cannot delete a show that has bookings or active holds')
      );
    }

    await show.deleteOne();
    res.status(200).json({ message: 'Show deleted' });
  } catch (error) {
    next(error);
  }
}
