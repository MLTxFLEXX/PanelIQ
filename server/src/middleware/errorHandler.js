import multer from 'multer';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Centralized error handler normalizing Multer, Prisma, and application errors.
 */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Resume PDF must be 5 MB or smaller.' });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'A record with that unique value already exists.' });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Requested record was not found.' });
    }
    return res.status(400).json({ error: 'Database request could not be completed.' });
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    return res.status(503).json({
      error: 'Database connection unavailable. Check DATABASE_URL in server/.env.',
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  const message =
    statusCode >= 500 && env.isProduction
      ? 'Internal server error.'
      : err.message || 'Internal server error.';

  if (statusCode >= 500) {
    console.error('[PanelIQ API Error]', err);
  }

  return res.status(statusCode).json({ error: message });
}
