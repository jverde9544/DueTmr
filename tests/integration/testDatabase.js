// Shared setup for integration tests, which run against a real PostgreSQL
// database instead of the in-memory fakes.
//
// They only run when TEST_DATABASE_URL is set (GitHub Actions sets it, using
// a throwaway Postgres container). Without it they are skipped, so `npm test`
// still works on a laptop with no database.
//
// Jest runs test files in parallel, so each file gets its own Postgres schema
// (a separate namespace of tables) and cannot see or break another file's data.
const { Pool } = require('pg');
const initSchema = require('../../src/db/initSchema');

const url = process.env.TEST_DATABASE_URL;
const describeWithDatabase = url ? describe : describe.skip;

function createTestDatabase(name) {
  const schema = `it_${name}_${process.pid}`;
  const pool = new Pool({ connectionString: url, options: `-c search_path=${schema}` });

  return {
    pool,

    // Fresh, empty tables in this file's own schema. initSchema runs twice
    // to prove it is safe to run on every server start.
    async setUp() {
      await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await pool.query(`CREATE SCHEMA ${schema}`);
      await initSchema(pool);
      await initSchema(pool);
    },

    async clear() {
      await pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
    },

    async tearDown() {
      await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await pool.end();
    },
  };
}

module.exports = { createTestDatabase, describeWithDatabase };
