import 'dotenv/config';

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

/**
 * Validate required secrets early in production while allowing developers
 * to inspect helpful warnings locally before populating .env.
 */
function requireEnv(name, fallback = '') {
  const value = process.env[name];
  if (!value && isProduction) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value || fallback;
}

const sameSiteRaw = (process.env.COOKIE_SAME_SITE || 'lax').toLowerCase();
const cookieSameSite = ['lax', 'strict', 'none'].includes(sameSiteRaw)
  ? sameSiteRaw
  : 'lax';

export const env = {
  nodeEnv,
  isProduction,
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: requireEnv('JWT_SECRET', ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.COOKIE_NAME || 'paneliq_session',
  cookieSecure: process.env.COOKIE_SECURE === 'true' || isProduction,
  cookieSameSite,
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  razorpayTestMode: process.env.RAZORPAY_TEST_MODE === 'true',
};

export function assertAuthConfigured() {
  if (!env.jwtSecret || env.jwtSecret.length < 16) {
    const error = new Error(
      'JWT_SECRET is missing or too short in server/.env. Set a strong secret (at least 32 characters).'
    );
    error.statusCode = 500;
    throw error;
  }
}
