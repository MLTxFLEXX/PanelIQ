import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { clearAuthCookie, setAuthCookie, signAuthToken } from '../lib/jwt.js';
import { PUBLIC_USER_SELECT } from '../middleware/auth.js';

const BCRYPT_SALT_ROUNDS = 10;

function formatUserResponse(user) {
  const resumeText = user.resumeText || null;
  const wordCount = resumeText ? resumeText.trim().split(/\s+/).filter(Boolean).length : 0;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    branch: user.branch,
    credits: user.credits,
    hasResume: Boolean(resumeText),
    resumeText,
    resumeFileName: user.resumeFileName,
    resumeUpdatedAt: user.resumeUpdatedAt,
    resumeStats: resumeText
      ? {
          characterCount: resumeText.length,
          wordCount,
        }
      : null,
    createdAt: user.createdAt,
  };
}

/**
 * POST /api/auth/register
 * Creates a new student account, hashes the password, and sets an httpOnly JWT cookie.
 */
export async function register(req, res, next) {
  try {
    const { name, email, password, branch } = req.validatedBody;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        branch: branch.trim(),
      },
      select: PUBLIC_USER_SELECT,
    });

    const token = signAuthToken({ sub: user.id, email: user.email });
    setAuthCookie(res, token);

    return res.status(201).json({
      message: 'Account created successfully.',
      user: formatUserResponse(user),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/login
 * Authenticates a user by email/password and sets an httpOnly JWT cookie.
 */
export async function login(req, res, next) {
  try {
    const { email, password } = req.validatedBody;
    const normalizedEmail = email.toLowerCase().trim();

    const userRecord = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!userRecord) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isPasswordValid = await bcrypt.compare(password, userRecord.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signAuthToken({ sub: userRecord.id, email: userRecord.email });
    setAuthCookie(res, token);

    return res.json({
      message: 'Logged in successfully.',
      user: formatUserResponse(userRecord),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/auth/me
 * Returns the currently authenticated user's profile and resume status.
 */
export async function me(req, res) {
  return res.json({ user: formatUserResponse(req.user) });
}

/**
 * POST /api/auth/logout
 * Clears the httpOnly JWT session cookie.
 */
export async function logout(_req, res) {
  clearAuthCookie(res);
  return res.json({ message: 'Logged out successfully.' });
}
