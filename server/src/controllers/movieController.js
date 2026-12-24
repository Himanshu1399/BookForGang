import Movie from '../models/Movie.js';
import Show from '../models/Show.js';
import Venue from '../models/Venue.js';
import { getISTDayRange } from '../utils/istDate.js';

function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function getMovies(req, res, next) {
  try {
    const { search, genre, language, page = 1, limit = 10 } = req.query;
    const filter = {};

    if (search?.trim()) {
      filter.title = { $regex: search.trim(), $options: 'i' };
    }
    if (genre?.trim()) {
      filter.genre = { $regex: `^${genre.trim()}$`, $options: 'i' };
    }
    if (language?.trim()) {
      filter.language = { $regex: `^${language.trim()}$`, $options: 'i' };
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));

    const [movies, total] = await Promise.all([
      Movie.find(filter)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum),
      Movie.countDocuments(filter),
    ]);

    res.status(200).json({
      movies,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      total,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMovieById(req, res, next) {
  try {
    const movie = await Movie.findById(req.params.id);
    if (!movie) {
      return next(createError(404, 'Movie not found'));
    }

    res.status(200).json({ movie });
  } catch (error) {
    next(error);
  }
}

export async function getMovieShows(req, res, next) {
  try {
    const movie = await Movie.findById(req.params.id);
    if (!movie) {
      return next(createError(404, 'Movie not found'));
    }

    const now = new Date();
    const query = {
      movie: req.params.id,
      startTime: { $gte: now },
    };

    if (req.query.date) {
      const range = getISTDayRange(req.query.date.trim());
      if (!range) {
        return next(createError(400, 'Invalid date format. Use YYYY-MM-DD'));
      }
      query.startTime = {
        $gte: new Date(Math.max(now.getTime(), range.start.getTime())),
        $lte: range.end,
      };
    }

    if (req.query.city?.trim()) {
      const venues = await Venue.find({
        city: { $regex: `^${req.query.city.trim()}$`, $options: 'i' },
      }).select('_id');
      query.venue = { $in: venues.map((v) => v._id) };
    }

    const shows = await Show.find(query)
      .populate('venue', 'name city rows seatsPerRow')
      .sort({ startTime: 1 });

    res.status(200).json({ shows });
  } catch (error) {
    next(error);
  }
}

export async function createMovie(req, res, next) {
  try {
    const { title, description, genre, language, duration, posterUrl } = req.body || {};

    if (!title?.trim() || !description?.trim() || !genre?.trim() || !language?.trim() || duration === undefined) {
      return next(createError(400, 'Title, description, genre, language, and duration are required'));
    }

    const movie = await Movie.create({
      title: title.trim(),
      description: description.trim(),
      genre: genre.trim(),
      language: language.trim(),
      duration: Number(duration),
      posterUrl: posterUrl?.trim() || '',
    });

    res.status(201).json({ movie });
  } catch (error) {
    next(error);
  }
}

export async function updateMovie(req, res, next) {
  try {
    const { title, description, genre, language, duration, posterUrl } = req.body || {};
    const updates = {};

    if (title !== undefined) updates.title = title.trim();
    if (description !== undefined) updates.description = description.trim();
    if (genre !== undefined) updates.genre = genre.trim();
    if (language !== undefined) updates.language = language.trim();
    if (duration !== undefined) updates.duration = Number(duration);
    if (posterUrl !== undefined) updates.posterUrl = posterUrl.trim();

    const movie = await Movie.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!movie) {
      return next(createError(404, 'Movie not found'));
    }

    res.status(200).json({ movie });
  } catch (error) {
    next(error);
  }
}

export async function deleteMovie(req, res, next) {
  try {
    const movie = await Movie.findById(req.params.id);
    if (!movie) {
      return next(createError(404, 'Movie not found'));
    }

    const hasShows = await Show.exists({ movie: req.params.id });
    if (hasShows) {
      return next(createError(400, 'Cannot delete movie that has shows'));
    }

    await movie.deleteOne();
    res.status(200).json({ message: 'Movie deleted' });
  } catch (error) {
    next(error);
  }
}
