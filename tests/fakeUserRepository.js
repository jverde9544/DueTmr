// An in-memory stand-in for the real repository, used only by tests.
function createFakeUserRepository() {
  const users = [];
  return {
    async create(email, passwordHash) {
      if (users.some((user) => user.email === email)) return null;
      const user = { id: users.length + 1, email, password_hash: passwordHash,
        study_hours: { mon: 2, tue: 2, wed: 2, thu: 2, fri: 2, sat: 0, sun: 0 },
        preferences: { rankingMethod: 'deadline', timeZone: 'UTC', remindersOn: true } };
      users.push(user);
      return { id: user.id, email: user.email };
    },
    async findByEmail(email) {
      return users.find((user) => user.email === email) || null;
    },
    async findById(id) {
      const user = users.find((u) => u.id === id);
      return user ? { id: user.id, email: user.email } : null;
    },
    async getStudyHours(id) {
      const user = users.find((u) => u.id === id);
      return user ? user.study_hours : null;
    },
    async updateStudyHours(id, hours) {
      const user = users.find((u) => u.id === id);
      if (!user) return null;
      user.study_hours = hours;
      return hours;
    },
    async getPreferences(id) {
      const user = users.find((u) => u.id === id);
      return user ? { ...user.preferences } : null;
    },
    async updatePreferences(id, changes) {
      const user = users.find((u) => u.id === id);
      if (!user) return null;
      for (const [key, value] of Object.entries(changes)) {
        if (value !== undefined && value !== null) user.preferences[key] = value;
      }
      return { ...user.preferences };
    },
    users,
  };
}

module.exports = createFakeUserRepository;
