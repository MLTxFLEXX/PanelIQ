import app from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';

const server = app.listen(env.port, () => {
  console.log(`PanelIQ API listening on http://localhost:${env.port}`);
  console.log(`CORS allowed origin(s): ${env.clientUrl}`);

  if (!env.jwtSecret) {
    console.warn('WARNING: JWT_SECRET is not set. Copy server/.env.example to server/.env.');
  }
  if (!env.databaseUrl) {
    console.warn('WARNING: DATABASE_URL is not set. Configure your Neon PostgreSQL connection string.');
  }
});

async function shutdown(signal) {
  console.log(`\nReceived ${signal}. Closing server gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
