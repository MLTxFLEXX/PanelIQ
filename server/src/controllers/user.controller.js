import path from 'node:path';
import { prisma } from '../lib/prisma.js';
import { extractPdfText } from '../lib/pdf.js';
import { PUBLIC_USER_SELECT } from '../middleware/auth.js';

function sanitizeFileName(rawName) {
  const base = path.basename(rawName || 'resume.pdf');
  return base.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120);
}

/**
 * POST /api/user/resume
 * Accepts a multipart/form-data PDF upload under field name "resume",
 * extracts plain text via pdf-parse, and stores it on User.resumeText.
 */
export async function uploadResume(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a PDF file under the "resume" field.' });
    }

    const { text, pageCount } = await extractPdfText(req.file.buffer);
    const safeFileName = sanitizeFileName(req.file.originalname);

    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        resumeText: text,
        resumeFileName: safeFileName,
        resumeUpdatedAt: new Date(),
      },
      select: PUBLIC_USER_SELECT,
    });

    const wordCount = text.split(/\s+/).filter(Boolean).length;

    return res.json({
      message: 'Resume uploaded and parsed successfully.',
      resume: {
        fileName: updatedUser.resumeFileName,
        updatedAt: updatedUser.resumeUpdatedAt,
        pageCount,
        characterCount: text.length,
        wordCount,
        preview: text.slice(0, 1200),
      },
      user: {
        ...updatedUser,
        hasResume: true,
        resumeStats: {
          characterCount: text.length,
          wordCount,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/user/resume
 * Clears the stored resume text and metadata for the authenticated user.
 */
export async function deleteResume(req, res, next) {
  try {
    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        resumeText: null,
        resumeFileName: null,
        resumeUpdatedAt: null,
      },
      select: PUBLIC_USER_SELECT,
    });

    return res.json({
      message: 'Resume removed.',
      user: {
        ...updatedUser,
        hasResume: false,
        resumeStats: null,
      },
    });
  } catch (error) {
    return next(error);
  }
}
