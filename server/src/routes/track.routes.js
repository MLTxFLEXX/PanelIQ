import { Router } from 'express';
import { getTrackById, listTracks } from '../controllers/track.controller.js';

const router = Router();

router.get('/', listTracks);
router.get('/:id', getTrackById);

export default router;
