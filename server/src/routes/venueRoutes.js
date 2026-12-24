import { Router } from 'express';
import {
  getVenues,
  createVenue,
  updateVenue,
  deleteVenue,
} from '../controllers/venueController.js';
import { protect, allowRoles } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, allowRoles('admin'));

router.get('/', getVenues);
router.post('/', createVenue);
router.put('/:id', updateVenue);
router.delete('/:id', deleteVenue);

export default router;
