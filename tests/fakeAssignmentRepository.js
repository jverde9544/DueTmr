// An in-memory stand-in for the real assignment repository, used only by tests.
// Like the real one, it checks that a course belongs to the user.
function createFakeAssignmentRepository(courseRepository) {
  const assignments = [];
  let nextId = 1;

  async function ownedCourse(userId, courseId) {
    const courses = await courseRepository.listByUser(userId);
    return courses.find((c) => c.id === courseId) || null;
  }

  async function view(assignment) {
    const courses = await courseRepository.listByUser(assignment.userId);
    const course = courses.find((c) => c.id === assignment.courseId);
    const { userId, ...rest } = assignment;
    return { ...rest, courseName: course.name, courseColor: course.color };
  }

  return {
    async findById(userId, id) {
      const found = assignments.find((a) => a.id === id && a.userId === userId);
      return found ? view(found) : null;
    },
    async listByUser(userId) {
      const mine = assignments
        .filter((a) => a.userId === userId)
        .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt) || a.id - b.id);
      return Promise.all(mine.map(view));
    },
    async create(userId, data) {
      if (!(await ownedCourse(userId, data.courseId))) return null;
      const assignment = { id: nextId++, userId, doneHours: 0, completedAt: null, ...data };
      assignments.push(assignment);
      return view(assignment);
    },
    async update(userId, id, data) {
      const found = assignments.find((a) => a.id === id && a.userId === userId);
      if (!found || !(await ownedCourse(userId, data.courseId))) return null;
      Object.assign(found, data);
      return view(found);
    },
    async addProgress(userId, id, hours) {
      const found = assignments.find((a) => a.id === id && a.userId === userId);
      if (!found || found.completedAt) return null;
      found.doneHours += hours;
      return view(found);
    },
    async setCompleted(userId, id, completed) {
      const found = assignments.find((a) => a.id === id && a.userId === userId);
      if (!found) return null;
      found.completedAt = completed ? found.completedAt || new Date().toISOString() : null;
      return view(found);
    },
    async remove(userId, id) {
      const index = assignments.findIndex((a) => a.id === id && a.userId === userId);
      if (index === -1) return false;
      assignments.splice(index, 1);
      return true;
    },
  };
}

module.exports = createFakeAssignmentRepository;
