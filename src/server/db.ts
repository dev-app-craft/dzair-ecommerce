import { PrismaClient } from "@prisma/client";

const DEV_DATABASE_URL =
  "postgresql://runner@127.0.0.1:5433/dzair_dev?schema=public";

export function databaseUrl(): string {
  return process.env.DATABASE_URL ?? DEV_DATABASE_URL;
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: databaseUrl(),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
