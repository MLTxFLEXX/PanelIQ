import { env } from '../config/env.js';
import { verifyAuthToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';

export const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  branch: true,
  credits: true,
  resumeText: true,
  resumeFileName: true,
  resumeUpdatedAt: true,
  createdAt: true,
};

/**
 * Verifies the httpOnly JWT cookie and attaches the authenticated user to req.user.
 */
export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[env.cookieName];
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const decoded = verifyAuthToken(token);
    if (!decoded?.sub) {
      return res.status(401).json({ error: 'Invalid session token. Please log in again.' });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: PUBLIC_USER_SELECT,
    });

    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    return next(error);
  }
}
