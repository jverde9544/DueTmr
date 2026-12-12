// SERVICE LAYER (courses): validation and rules. No SQL here.
const { AppError, DUPLICATE_COURSE } = require('../errors');

const MAX_NAME_LENGTH = 60;
const DEFAULT_COLOR = '#2457d6';
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function parseCourse({ name, color } = {}) {
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (!cleanName) throw new AppError('Course name is required.', 400);
  if (cleanName.length > MAX_NAME_LENGTH) {
    throw new AppError(`Course name must be ${MAX_NAME_LENGTH} characters or less.`, 400);
  }
  if (color !== undefined && !COLOR_PATTERN.test(color)) {
    throw new AppError('Pick a valid color.', 400);
  }
  return { name: cleanName, color: color ? color.toLowerCase() : DEFAULT_COLOR };
}

function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    throw new AppError('Course not found.', 404);
  }
  return id;
}

// Turns the repository's duplicate-name signal into a friendly message.
async function guardDuplicate(action) {
  try {
    return await action();
  } catch (error) {
    if (error.code === DUPLICATE_COURSE) {
      throw new AppError('You already have a course with that name.', 409);
    }
    throw error;
  }
}

function createCourseService(courseRepository) {
  return {
    async list(userId) {
      return courseRepository.listByUser(userId);
    },

    async create(userId, input) {
      const { name, color } = parseCourse(input);
      return guardDuplicate(() => courseRepository.create(userId, name, color));
    },

    async update(userId, rawId, input) {
      const id = parseId(rawId);
      const { name, color } = parseCourse(input);
      const course = await guardDuplicate(() => courseRepository.update(userId, id, name, color));
      if (!course) throw new AppError('Course not found.', 404);
      return course;
    },

    async remove(userId, rawId) {
      const id = parseId(rawId);
      const removed = await courseRepository.remove(userId, id);
      if (!removed) throw new AppError('Course not found.', 404);
    },
  };
}

module.exports = { createCourseService };
