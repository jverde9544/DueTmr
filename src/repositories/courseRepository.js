// REPOSITORY PATTERN (courses)
// All course SQL lives here. Every query includes user_id, so a student can
// only ever read or change their own courses.
const { DUPLICATE_COURSE } = require('../errors');

const UNIQUE_VIOLATION = '23505';

function translate(error) {
  if (error.code === UNIQUE_VIOLATION) {
    const duplicate = new Error('Duplicate course name');
    duplicate.code = DUPLICATE_COURSE;
    return duplicate;
  }
  return error;
}

function createCourseRepository(db) {
  return {
    async listByUser(userId) {
      const result = await db.query(
        'SELECT id, name, color FROM courses WHERE user_id = $1 ORDER BY id',
        [userId]
      );
      return result.rows;
    },

    async create(userId, name, color) {
      try {
        const result = await db.query(
          'INSERT INTO courses (user_id, name, color) VALUES ($1, $2, $3) RETURNING id, name, color',
          [userId, name, color]
        );
        return result.rows[0];
      } catch (error) {
        throw translate(error);
      }
    },

    // Returns the updated course, or null if it is not this user's course.
    async update(userId, id, name, color) {
      try {
        const result = await db.query(
          'UPDATE courses SET name = $3, color = $4 WHERE id = $2 AND user_id = $1 RETURNING id, name, color',
          [userId, id, name, color]
        );
        return result.rows[0] || null;
      } catch (error) {
        throw translate(error);
      }
    },

    // Returns true if a course was deleted.
    async remove(userId, id) {
      const result = await db.query(
        'DELETE FROM courses WHERE id = $2 AND user_id = $1',
        [userId, id]
      );
      return result.rowCount > 0;
    },
  };
}

module.exports = createCourseRepository;
