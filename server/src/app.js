import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import trackRoutes from './routes/track.routes.js';
import sessionRoutes from './routes/session.routes.js';
import interviewRoutes from './routes/interview.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();

// Security headers
app.use(helmet());

// CORS configured for httpOnly cookie credentials from the Vite frontend
const allowedOrigins = env.clientUrl
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / curl / Postman requests without an Origin header
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const error = new Error(`Origin ${origin} is not allowed by CORS.`);
      error.statusCode = 403;
      return callback(error);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(morgan(env.isProduction ? 'combined' : 'dev'));
// Preserve raw request bytes for Razorpay webhook HMAC SHA256 signature verification
app.use(
  express.json({
    limit: '6mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Health endpoint verifying live PostgreSQL connectivity
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      service: 'paneliq-api',
      database: 'connected',
      geminiConfigured: Boolean(env.geminiApiKey),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({
      status: 'degraded',
      service: 'paneliq-api',
      database: 'disconnected',
      error: env.isProduction ? 'Database unavailable' : error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// Core Phase 1 API routes
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/tracks', trackRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/interview', interviewRoutes);
app.use('/api/payments', paymentRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
