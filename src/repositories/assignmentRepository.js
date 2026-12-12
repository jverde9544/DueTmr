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
             est_hours = $6::float8, weight = $7::float8
         FROM courses c
         WHERE a.id = $2 AND c.id = $3 AND c.user_id = $1
           AND a.course_id IN (SELECT id FROM courses WHERE user_id = $1)
         RETURNING a.id`,
        [userId, id, courseId, title, dueAt, estHours, weight]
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
