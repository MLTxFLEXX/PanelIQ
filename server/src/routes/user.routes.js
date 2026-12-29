import { Router } from 'express';
import { deleteResume, uploadResume } from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { resumeUpload } from '../middleware/upload.js';

const router = Router();

router.post('/resume', requireAuth, resumeUpload.single('resume'), uploadResume);
router.delete('/resume', requireAuth, deleteResume);

export default router;
