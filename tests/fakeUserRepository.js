// An in-memory stand-in for the real repository, used only by tests.
function createFakeUserRepository() {
  const users = [];
  return {
    async create(email, passwordHash) {
      if (users.some((user) => user.email === email)) return null;
      const user = { id: users.length + 1, email, password_hash: passwordHash };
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
    users,
  };
}

module.exports = createFakeUserRepository;
