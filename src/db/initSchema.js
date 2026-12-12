// Creates or updates the tables the app needs.
// Safe to run every time the server starts.
async function initSchema(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      reminders_on  BOOLEAN NOT NULL DEFAULT TRUE,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // Hours available to study on each weekday (added for DUET-2).
  await db.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS study_hours JSONB NOT NULL
      DEFAULT '{"mon":2,"tue":2,"wed":2,"thu":2,"fri":2,"sat":0,"sun":0}'
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS courses (
      id         SERIAL PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name       TEXT NOT NULL,
      color      TEXT NOT NULL DEFAULT '#2457d6',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // A student cannot have two courses with the same name (ignoring case).
  await db.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS courses_user_name_idx
      ON courses (user_id, lower(name))
  `);
}

module.exports = initSchema;
