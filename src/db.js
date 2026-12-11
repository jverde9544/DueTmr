const { Pool } = require('pg');

// One shared connection pool. The secret stays in an environment variable.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

pool.on('error', (error) => console.error('Database error:', error.message));

module.exports = pool;