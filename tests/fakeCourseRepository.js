// An in-memory stand-in for the real course repository, used only by tests.
// It behaves like the real one: scoped by user, and duplicate names (ignoring
// case) for the same user are rejected.
const { DUPLICATE_COURSE } = require('../src/errors');

function duplicateError() {
  const error = new Error('Duplicate course name');
  error.code = DUPLICATE_COURSE;
  return error;
}

function createFakeCourseRepository() {
  const courses = [];
  let nextId = 1;
  const isDuplicate = (userId, name, ignoreId) =>
    courses.some((c) => c.userId === userId && c.id !== ignoreId && c.name.toLowerCase() === name.toLowerCase());
  const publicView = ({ id, name, color }) => ({ id, name, color });

  return {
    async listByUser(userId) {
      return courses.filter((c) => c.userId === userId).map(publicView);
    },
    async create(userId, name, color) {
      if (isDuplicate(userId, name)) throw duplicateError();
      const course = { id: nextId++, userId, name, color };
      courses.push(course);
      return publicView(course);
    },
    async update(userId, id, name, color) {
      const course = courses.find((c) => c.id === id && c.userId === userId);
      if (!course) return null;
      if (isDuplicate(userId, name, id)) throw duplicateError();
      Object.assign(course, { name, color });
      return publicView(course);
    },
    async remove(userId, id) {
      const index = courses.findIndex((c) => c.id === id && c.userId === userId);
      if (index === -1) return false;
      courses.splice(index, 1);
      return true;
    },
  };
}

module.exports = createFakeCourseRepository;
