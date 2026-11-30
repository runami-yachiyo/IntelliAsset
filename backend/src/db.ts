import path from 'node:path';
import dotenv from 'dotenv';
import { PrismaClient, Prisma } from '@prisma/client';
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
// Compiled server runs under dist/server/backend/src; use the project cwd as fallback.
dotenv.config({ path: path.resolve(process.cwd(), '.env'), quiet: true });
const url = new URL(process.env.DATABASE_URL || 'postgresql://localhost');
if (!process.env.DATABASE_URL) {
  url.hostname = process.env.DB_HOST || 'localhost';
  url.port = process.env.DB_PORT || '5432';
  url.username = process.env.DB_USER || 'postgres';
  url.password = process.env.DB_PASSWORD || '';
  url.pathname = '/' + (process.env.DB_NAME || 'intelliasset');
}
if (process.env.DB_SCHEMA) {
  if (!/^[a-z_][a-z0-9_]*$/.test(process.env.DB_SCHEMA)) throw Error('Invalid DB_SCHEMA');
  url.searchParams.set('schema', process.env.DB_SCHEMA);
}
export const db = new PrismaClient({ datasourceUrl: url.href });
// Only fixed, server-owned SQL is accepted here. Values remain separate bound parameters.
export async function query<T>(sql: string, values: unknown[] = []): Promise<{ rows: T[] }> {
  return { rows: await db.$queryRawUnsafe<T[]>(sql, ...values) };
}
export { Prisma };
