import { PrismaClient } from "@prisma/client";

// Singleton de Prisma para el runtime del servidor (Next.js recarga módulos
// en desarrollo y multiplicaría conexiones).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
