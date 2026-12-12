// SERVICE LAYER (assignments): validation and rules. No SQL here.
// Validation problems are reported per field so the page can show each
// message beside the field that needs fixing.
const { AppError } = require('../errors');

const MAX_TITLE_LENGTH = 100;
const MAX_ESTIMATED_HOURS = 200;
const COURSE_MESSAGE = 'Choose one of your courses.';

function parseTitle(raw, fields) {
  const title = typeof raw === 'string' ? raw.trim() : '';
  if (!title) fields.title = 'Title is required.';
  else if (title.length > MAX_TITLE_LENGTH) {
    fields.title = `Title must be ${MAX_TITLE_LENGTH} characters or less.`;
  }
  return title;
}

function parseCourseId(raw, fields) {
  const usable = typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '');
  const id = usable ? Number(raw) : NaN;
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    fields.courseId = COURSE_MESSAGE;
  }
  return id;
}

function parseDueAt(raw, fields) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    fields.dueAt = 'Due date is required.';
    return null;
  }
  const date = new Date(raw);
  const year = date.getUTCFullYear();
  if (Number.isNaN(date.getTime()) || year < 2000 || year > 2100) {
    fields.dueAt = 'Enter a valid due date and time.';
    return null;
  }
  return date.toISOString();
}

function parseEstimatedHours(raw, fields) {
  if (raw === undefined || raw === null) {
    fields.estHours = 'Estimated hours are required.';
    return null;
  }
  const valid =
    typeof raw === 'number' && Number.isFinite(raw) &&
    raw > 0 && raw <= MAX_ESTIMATED_HOURS && (raw * 4) % 1 === 0;
  if (!valid) {
    fields.estHours = `Enter estimated hours from 0.25 to ${MAX_ESTIMATED_HOURS} (in steps of 0.25).`;
    return null;
  }
  return raw;
}

// Grade weight is optional: empty means "not set".
function parseWeight(raw, fields) {
  if (raw === undefined || raw === null || raw === '') return null;
  const valid = typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 100;
  if (!valid) {
    fields.weight = 'Grade weight must be a number from 0 to 100.';
    return null;
  }
  return raw;
}

function parseAssignment(input) {
  const body = input || {};
  const fields = {};
  const assignment = {
    title: parseTitle(body.title, fields),
    courseId: parseCourseId(body.courseId, fields),
    dueAt: parseDueAt(body.dueAt, fields),
    estHours: parseEstimatedHours(body.estHours, fields),
    weight: parseWeight(body.weight, fields),
  };
  if (Object.keys(fields).length > 0) {
    throw new AppError('Please fix the highlighted fields.', 400, fields);
  }
  return assignment;
}

function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    throw new AppError('Assignment not found.', 404);
  }
  return id;
}

const MAX_HOURS_PER_ENTRY = 24;

function parseHoursWorked(raw) {
  const valid =
    typeof raw === 'number' && Number.isFinite(raw) &&
    raw > 0 && raw <= MAX_HOURS_PER_ENTRY && (raw * 4) % 1 === 0;
  if (!valid) {
    throw new AppError('Please fix the highlighted fields.', 400, {
      hours: `Enter hours from 0.25 to ${MAX_HOURS_PER_ENTRY} (in steps of 0.25).`,
    });
  }
  return raw;
}

// Adds what the dashboard needs: hours still to do, and whether it is late.
function withProgress(assignment, now) {
  const remainingHours = Math.max(0, assignment.estHours - assignment.doneHours);
  const overdue = !assignment.completedAt && new Date(assignment.dueAt) < now;
  return { ...assignment, remainingHours, overdue };
}

const byDueDate = (a, b) => new Date(a.dueAt) - new Date(b.dueAt) || a.id - b.id;
const byNewestCompleted = (a, b) => new Date(b.completedAt) - new Date(a.completedAt) || b.id - a.id;

// "now" can be replaced in tests so overdue checks do not depend on the clock.
function createAssignmentService(assignmentRepository, { now = () => new Date() } = {}) {
  async function findOwned(userId, rawId) {
    const id = parseId(rawId);
    const assignment = await assignmentRepository.findById(userId, id);
    if (!assignment) throw new AppError('Assignment not found.', 404);
    return assignment;
  }

  return {
    // Open work soonest-due first (overdue items first of all), and the
    // completed list kept separately.
    async dashboard(userId) {
      const all = (await assignmentRepository.listByUser(userId)).map((a) => withProgress(a, now()));
      return {
        open: all.filter((a) => !a.completedAt).sort(byDueDate),
        completed: all.filter((a) => a.completedAt).sort(byNewestCompleted),
      };
    },

    // Logging hours reduces the remaining estimate.
    async logProgress(userId, rawId, rawHours) {
      const assignment = await findOwned(userId, rawId);
      const hours = parseHoursWorked(rawHours);
      if (assignment.completedAt) {
        throw new AppError('This assignment is complete. Reopen it to log more hours.', 409);
      }
      const updated = await assignmentRepository.addProgress(userId, assignment.id, hours);
      if (!updated) throw new AppError('This assignment is complete. Reopen it to log more hours.', 409);
      return withProgress(updated, now());
    },

    async complete(userId, rawId) {
      const assignment = await findOwned(userId, rawId);
      const updated = await assignmentRepository.setCompleted(userId, assignment.id, true);
      return withProgress(updated, now());
    },

    async reopen(userId, rawId) {
      const assignment = await findOwned(userId, rawId);
      const updated = await assignmentRepository.setCompleted(userId, assignment.id, false);
      return withProgress(updated, now());
    },

    async list(userId) {
      return assignmentRepository.listByUser(userId);
    },

    async create(userId, input) {
      const assignment = parseAssignment(input);
      const created = await assignmentRepository.create(userId, assignment);
      if (!created) throw new AppError('Please fix the highlighted fields.', 400, { courseId: COURSE_MESSAGE });
      return created;
    },

    async update(userId, rawId, input) {
      const id = parseId(rawId);
      const assignment = parseAssignment(input);
      if (!(await assignmentRepository.findById(userId, id))) {
        throw new AppError('Assignment not found.', 404);
      }
      const updated = await assignmentRepository.update(userId, id, assignment);
      if (!updated) throw new AppError('Please fix the highlighted fields.', 400, { courseId: COURSE_MESSAGE });
      return updated;
    },

    async remove(userId, rawId) {
      const id = parseId(rawId);
      if (!(await assignmentRepository.remove(userId, id))) {
        throw new AppError('Assignment not found.', 404);
      }
    },
  };
}

module.exports = { createAssignmentService };
