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

  // Preferences (added for DUET-5): ranking method and the student's time
  // zone, used to decide which calendar day a due date falls on.
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS ranking_method TEXT NOT NULL DEFAULT 'deadline'`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS time_zone TEXT NOT NULL DEFAULT 'UTC'`);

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

  // Assignments belong to a course. Deleting a course deletes its assignments.
  // done_hours and completed_at are used by the dashboard (DUET-4).
  await db.query(`
    CREATE TABLE IF NOT EXISTS assignments (
      id           SERIAL PRIMARY KEY,
      course_id    INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      title        TEXT NOT NULL,
      due_at       TIMESTAMPTZ NOT NULL,
      est_hours    DOUBLE PRECISION NOT NULL CHECK (est_hours > 0),
      done_hours   DOUBLE PRECISION NOT NULL DEFAULT 0,
      weight       DOUBLE PRECISION CHECK (weight >= 0 AND weight <= 100),
      completed_at TIMESTAMPTZ,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.query('CREATE INDEX IF NOT EXISTS assignments_course_idx ON assignments (course_id)');

  // When the deadline reminder email was sent (DUET-8). NULL = not sent yet.
  // It is cleared when the due date changes, so a moved deadline gets a new
  // reminder.
  await db.query('ALTER TABLE assignments ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ');
  await db.query(`
    CREATE INDEX IF NOT EXISTS assignments_reminder_idx
      ON assignments (due_at) WHERE completed_at IS NULL AND reminder_sent_at IS NULL
  `);
}

module.exports = initSchema;
