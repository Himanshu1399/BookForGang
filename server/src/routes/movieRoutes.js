import { Router } from 'express';
import {
  getMovies,
  getMovieById,
  getMovieShows,
  createMovie,
  updateMovie,
  deleteMovie,
} from '../controllers/movieController.js';
import { protect, allowRoles } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', getMovies);
router.get('/:id', getMovieById);
router.get('/:id/shows', getMovieShows);

router.post('/', protect, allowRoles('admin'), createMovie);
router.put('/:id', protect, allowRoles('admin'), updateMovie);
router.delete('/:id', protect, allowRoles('admin'), deleteMovie);

export default router;
