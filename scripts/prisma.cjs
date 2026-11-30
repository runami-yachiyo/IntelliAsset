// Build connection settings from the existing .env without copying credentials into source.
const path = require('node:path');
const { spawnSync } = require('node:child_process');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const url = new URL('postgresql://localhost');
url.hostname = process.env.DB_HOST || 'localhost';
url.port = process.env.DB_PORT || '5432';
url.username = process.env.DB_USER || 'postgres';
url.password = process.env.DB_PASSWORD || '';
url.pathname = '/' + (process.env.DB_NAME || 'intelliasset');
url.searchParams.set('schema', process.env.DB_SCHEMA || 'public');
const result = spawnSync(
  process.execPath,
  [require.resolve('prisma/build/index.js'), ...process.argv.slice(2)],
  {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL || url.href },
    stdio: 'inherit',
  },
);
process.exitCode = result.status ?? 1;
