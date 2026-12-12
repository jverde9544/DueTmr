// REPOSITORY PATTERN (assignments)
// All assignment SQL lives here. Assignments have no user_id of their own, so
// every query goes through the course to check that it belongs to the user.

const SELECT_ASSIGNMENT = `
  SELECT a.id,
         a.course_id    AS "courseId",
         c.name         AS "courseName",
         c.color        AS "courseColor",
         a.title,
         a.due_at       AS "dueAt",
         a.est_hours    AS "estHours",
         a.done_hours   AS "doneHours",
         a.weight,
         a.completed_at AS "completedAt"
  FROM assignments a
  JOIN courses c ON c.id = a.course_id`;

function createAssignmentRepository(db) {
  async function findById(userId, id) {
    const result = await db.query(`${SELECT_ASSIGNMENT} WHERE a.id = $2 AND c.user_id = $1`, [userId, id]);
    return result.rows[0] || null;
  }

  return {
    findById,

    async listByUser(userId) {
      const result = await db.query(
        `${SELECT_ASSIGNMENT} WHERE c.user_id = $1 ORDER BY a.due_at, a.id`,
        [userId]
      );
      return result.rows;
    },

    // Returns the new assignment, or null if the course is not this user's.
    async create(userId, { courseId, title, dueAt, estHours, weight }) {
      const result = await db.query(
        `INSERT INTO assignments (course_id, title, due_at, est_hours, weight)
         SELECT c.id, $3::text, $4::timestamptz, $5::float8, $6::float8
         FROM courses c WHERE c.id = $2 AND c.user_id = $1
         RETURNING id`,
        [userId, courseId, title, dueAt, estHours, weight]
      );
      return result.rows[0] ? findById(userId, result.rows[0].id) : null;
    },

    // Returns the updated assignment, or null if the assignment or the chosen
    // course is not this user's.
    async update(userId, id, { courseId, title, dueAt, estHours, weight }) {
      const result = await db.query(
        `UPDATE assignments a
         SET course_id = c.id, title = $4::text, due_at = $5::timestamptz,
             est_hours = $6::float8, weight = $7::float8,
             -- A new due date gets a new reminder (DUET-8). On the right of
             -- "=", a.due_at is still the old value.
             reminder_sent_at = CASE WHEN a.due_at = $5::timestamptz
                                     THEN a.reminder_sent_at ELSE NULL END
         FROM courses c
         WHERE a.id = $2 AND c.id = $3 AND c.user_id = $1
           AND a.course_id IN (SELECT id FROM courses WHERE user_id = $1)
         RETURNING a.id`,
        [userId, id, courseId, title, dueAt, estHours, weight]
      );
      return result.rows[0] ? findById(userId, id) : null;
    },

    // Adds worked hours to an open assignment in one step (no read-then-write).
    // Returns the updated assignment, or null if it is not open or not this user's.
    async addProgress(userId, id, hours) {
      const result = await db.query(
        `UPDATE assignments SET done_hours = done_hours + $3::float8
         WHERE id = $2 AND completed_at IS NULL
           AND course_id IN (SELECT id FROM courses WHERE user_id = $1)
         RETURNING id`,
        [userId, id, hours]
      );
      return result.rows[0] ? findById(userId, id) : null;
    },

    // Marks an assignment complete (or reopens it). Completing twice keeps
    // the first completion time. Returns the assignment, or null if not found.
    async setCompleted(userId, id, completed) {
      const result = await db.query(
        `UPDATE assignments
         SET completed_at = CASE WHEN $3::boolean THEN COALESCE(completed_at, NOW()) ELSE NULL END
         WHERE id = $2 AND course_id IN (SELECT id FROM courses WHERE user_id = $1)
         RETURNING id`,
        [userId, id, completed]
      );
      return result.rows[0] ? findById(userId, id) : null;
    },

    // Returns true if an assignment was deleted.
    async remove(userId, id) {
      const result = await db.query(
        `DELETE FROM assignments
         WHERE id = $2 AND course_id IN (SELECT id FROM courses WHERE user_id = $1)`,
        [userId, id]
      );
      return result.rowCount > 0;
    },
  };
}

module.exports = createAssignmentRepository;
