// REPOSITORY PATTERN
// This is the only file that knows how users are stored (SQL).
// Services call these methods and never write SQL, so the rules in the
// service can be unit tested with a fake repository and no database.

const UNIQUE_VIOLATION = '23505';

function createUserRepository(db) {
  return {
    // Returns the new user, or null if the email is already taken.
    async create(email, passwordHash) {
      try {
        const result = await db.query(
          'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
          [email, passwordHash]
        );
        return result.rows[0];
      } catch (error) {
        if (error.code === UNIQUE_VIOLATION) return null;
        throw error;
      }
    },

    async findByEmail(email) {
      const result = await db.query(
        'SELECT id, email, password_hash FROM users WHERE email = $1',
        [email]
      );
      return result.rows[0] || null;
    },

    async findById(id) {
      const result = await db.query('SELECT id, email FROM users WHERE id = $1', [id]);
      return result.rows[0] || null;
    },

    async getStudyHours(id) {
      const result = await db.query('SELECT study_hours FROM users WHERE id = $1', [id]);
      return result.rows[0] ? result.rows[0].study_hours : null;
    },

    async updateStudyHours(id, hours) {
      const result = await db.query(
        'UPDATE users SET study_hours = $2 WHERE id = $1 RETURNING study_hours',
        [id, JSON.stringify(hours)]
      );
      return result.rows[0] ? result.rows[0].study_hours : null;
    },

    // Preferences are stored as columns; the app uses camelCase names.
    async getPreferences(id) {
      const result = await db.query(
        `SELECT ranking_method AS "rankingMethod", time_zone AS "timeZone",
                reminders_on AS "remindersOn"
         FROM users WHERE id = $1`,
        [id]
      );
      return result.rows[0] || null;
    },

    // Only the keys that are present are changed (COALESCE keeps the rest).
    async updatePreferences(id, { rankingMethod, timeZone, remindersOn }) {
      const result = await db.query(
        `UPDATE users
         SET ranking_method = COALESCE($2, ranking_method),
             time_zone      = COALESCE($3, time_zone),
             reminders_on   = COALESCE($4, reminders_on)
         WHERE id = $1
         RETURNING ranking_method AS "rankingMethod", time_zone AS "timeZone",
                   reminders_on AS "remindersOn"`,
        [id, rankingMethod ?? null, timeZone ?? null, remindersOn ?? null]
      );
      return result.rows[0] || null;
    },
  };
}

module.exports = createUserRepository;
