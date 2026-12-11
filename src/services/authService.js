// SERVICE LAYER
// Business rules for accounts: validation, hashing and login checks.
// It talks to storage only through the repository it is given.
const bcrypt = require('bcrypt');

class AuthError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything after 72 bytes
const LOGIN_ERROR = 'Invalid email or password.'; // same text for every login failure

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function validateCredentials(email, password) {
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    throw new AuthError('Enter a valid email address.', 400);
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new AuthError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, 400);
  }
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    throw new AuthError('Password is too long.', 400);
  }
}

function createAuthService(userRepository, { saltRounds = 10 } = {}) {
  // Used so an unknown email takes as long to check as a wrong password.
  const dummyHash = bcrypt.hashSync('not-a-real-password', saltRounds);

  return {
    async register(rawEmail, password) {
      const email = normalizeEmail(rawEmail);
      validateCredentials(email, password);

      const passwordHash = await bcrypt.hash(password, saltRounds);
      const user = await userRepository.create(email, passwordHash);
      if (!user) throw new AuthError('An account with that email already exists.', 409);
      return { id: user.id, email: user.email };
    },

    async login(rawEmail, password) {
      const email = normalizeEmail(rawEmail);
      const user = email ? await userRepository.findByEmail(email) : null;
      const hash = user ? user.password_hash : dummyHash;
      const passwordMatches =
        typeof password === 'string' && (await bcrypt.compare(password, hash));

      if (!user || !passwordMatches) throw new AuthError(LOGIN_ERROR, 401);
      return { id: user.id, email: user.email };
    },

    getUser(id) {
      return userRepository.findById(id);
    },
  };
}

module.exports = { createAuthService, AuthError, LOGIN_ERROR };
