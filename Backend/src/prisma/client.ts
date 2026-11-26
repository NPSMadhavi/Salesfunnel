// Unified Prisma Client initialization
// Supports production PostgreSQL and zero-dependency local SQLite

let prisma: any;

try {
  if (process.env.USE_POSTGRES === 'true') {
    const { PrismaClient } = require('@prisma/client');
    prisma = new PrismaClient();
  } else {
    // Default to generated SQLite client for standalone execution & sandbox safety
    const { PrismaClient } = require('@prisma/client-sqlite');
    prisma = new PrismaClient();
  }
} catch (err) {
  // Fallback to standard client
  const { PrismaClient } = require('@prisma/client-sqlite');
  prisma = new PrismaClient();
}

export default prisma;
