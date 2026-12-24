import Venue from '../models/Venue.js';
import Show from '../models/Show.js';

function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function getVenues(req, res, next) {
  try {
    const venues = await Venue.find().sort({ city: 1, name: 1 });
    res.status(200).json({ venues });
  } catch (error) {
    next(error);
  }
}

export async function createVenue(req, res, next) {
  try {
    const { name, city, rows, seatsPerRow } = req.body || {};

    if (!name?.trim() || !city?.trim() || rows === undefined || seatsPerRow === undefined) {
      return next(createError(400, 'Name, city, rows, and seatsPerRow are required'));
    }

    const venue = await Venue.create({
      name: name.trim(),
      city: city.trim(),
      rows: Number(rows),
      seatsPerRow: Number(seatsPerRow),
    });

    res.status(201).json({ venue });
  } catch (error) {
    next(error);
  }
}

export async function updateVenue(req, res, next) {
  try {
    const { name, city, rows, seatsPerRow } = req.body || {};
    const updates = {};

    if (name !== undefined) updates.name = name.trim();
    if (city !== undefined) updates.city = city.trim();
    if (rows !== undefined) updates.rows = Number(rows);
    if (seatsPerRow !== undefined) updates.seatsPerRow = Number(seatsPerRow);

    const venue = await Venue.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!venue) {
      return next(createError(404, 'Venue not found'));
    }

    res.status(200).json({ venue });
  } catch (error) {
    next(error);
  }
}

export async function deleteVenue(req, res, next) {
  try {
    const venue = await Venue.findById(req.params.id);
    if (!venue) {
      return next(createError(404, 'Venue not found'));
    }

    const hasShows = await Show.exists({ venue: req.params.id });
    if (hasShows) {
      return next(createError(400, 'Cannot delete venue that has shows'));
    }

    await venue.deleteOne();
    res.status(200).json({ message: 'Venue deleted' });
  } catch (error) {
    next(error);
  }
}
