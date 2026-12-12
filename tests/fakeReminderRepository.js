// An in-memory stand-in for the reminder repository, used only by tests.
// rows: [{ id, title, dueAt, courseName, userId, email, timeZone,
//          completed, remindersOn, reminderSentAt }]
function createFakeReminderRepository(rows) {
  return {
    rows,
    async listDue(from, to) {
      return rows
        .filter((r) => !r.completed && r.remindersOn !== false && !r.reminderSentAt)
        .filter((r) => new Date(r.dueAt) > new Date(from) && new Date(r.dueAt) <= new Date(to))
        .sort((a, b) => a.userId - b.userId || new Date(a.dueAt) - new Date(b.dueAt) || a.id - b.id)
        .map(({ id, title, dueAt, courseName, userId, email, timeZone }) =>
          ({ id, title, dueAt, courseName, userId, email, timeZone }));
    },
    async claim(ids) {
      const claimed = [];
      for (const row of rows) {
        if (ids.includes(row.id) && !row.reminderSentAt) {
          row.reminderSentAt = new Date().toISOString();
          claimed.push(row.id);
        }
      }
      return claimed;
    },
    async release(ids) {
      for (const row of rows) if (ids.includes(row.id)) row.reminderSentAt = null;
    },
  };
}

module.exports = createFakeReminderRepository;
