const migrate = require('../backend/migrate');
const pool = require('../backend/db');
migrate()
  .then(() => console.log('Migrations applied. Existing data preserved.'))
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
