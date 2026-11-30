import app from './app';
import { db } from './db';
import path from 'node:path';
// Retain the existing additive SQL migration runner and its audit triggers.
const migrate = require(path.resolve(process.cwd(), 'backend/migrate.js')) as () => Promise<void>;
const pool = require(path.resolve(process.cwd(), 'backend/db.js')) as { end: () => Promise<void> };
async function start() {
  if (Buffer.byteLength(process.env.JWT_SECRET || '', 'utf8') < 32)
    throw Error('JWT_SECRET must contain at least 32 bytes. Generate a random signing key.');
  await migrate();
  await db.$connect();
  const server = app.listen(Number(process.env.PORT) || 3000, process.env.HOST || '127.0.0.1', () =>
    console.log(
      'IntelliAsset React: http://localhost:' + (process.env.PORT || 3000) + '/app/dashboard',
    ),
  );
  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    server.close(() => void Promise.all([db.$disconnect(), pool.end()]));
  };
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
  server.on('error', (error) => {
    console.error('Server failed:', error.message);
    process.exitCode = 1;
    void db.$disconnect();
    void pool.end();
  });
}
void start().catch((error) => {
  console.error('Startup failed:', error instanceof Error ? error.message : 'Unknown');
  process.exitCode = 1;
  void db.$disconnect();
  void pool.end();
});
