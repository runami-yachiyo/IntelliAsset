const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

module.exports = {
  port: Number(process.env.PORT) || 3000,
  database: {
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 5432,
    ...(process.env.DB_SCHEMA && /^[a-z_][a-z0-9_]*$/.test(process.env.DB_SCHEMA)
      ? { options: `-c search_path=${process.env.DB_SCHEMA}` }
      : {}),
  },
};
