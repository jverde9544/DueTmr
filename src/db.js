const { Pool } = require('pg');
const logger = require('./logger');

// One shared connection pool. The secret stays in an environment variable.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

pool.on('error', (error) => logger.error('Database error', { error: error.message }));

module.exports = pool;