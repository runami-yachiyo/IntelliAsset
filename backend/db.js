const { Pool } = require('pg');
const { database } = require('./config');

// One shared pool; startup and tests control its lifetime.
module.exports = new Pool(database);
