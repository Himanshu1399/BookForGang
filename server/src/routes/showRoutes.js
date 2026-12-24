import { Router } from 'express';
import { createShow, updateShow, deleteShow } from '../controllers/showController.js';
import { protect, allowRoles } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, allowRoles('admin'));

router.post('/', createShow);
router.put('/:id', updateShow);
router.delete('/:id', deleteShow);

export default router;
