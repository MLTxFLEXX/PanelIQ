import { PrismaClient } from '@prisma/client';

/**
 * Reuse a single PrismaClient instance across hot reloads in development
 * so we do not exhaust Neon PostgreSQL connection limits.
 */
const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__paneliqPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__paneliqPrisma = prisma;
}
