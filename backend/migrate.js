const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('./db');
module.exports = async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('intelliasset_migrations'))");
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT now())',
    );
    const folder = path.join(__dirname, '../database/migrations');
    for (const name of (await fs.readdir(folder)).filter((n) => n.endsWith('.sql')).sort()) {
      if (!(await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name])).rowCount) {
        await client.query(await fs.readFile(path.join(folder, name), 'utf8'));
        await client.query('INSERT INTO schema_migrations(name) VALUES($1)', [name]);
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
