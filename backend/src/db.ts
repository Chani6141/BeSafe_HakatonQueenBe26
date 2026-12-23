import { PrismaClient } from '@prisma/client';
import { prismaUrl } from '../prisma/connection';

export const prisma = new PrismaClient(process.env.DATABASE_URL
    ? { datasourceUrl: prismaUrl(process.env.DATABASE_URL) }
    : undefined);

export async function checkDatabase(): Promise<void> {
    await prisma.$queryRaw`SELECT 1`;
}
