// Builds the Express app. Everything it needs is passed in (dependency
// injection), so tests can supply fakes instead of a real database.
const path = require('path');
const express = require('express');
const session = require('express-session');
const createUserRepository = require('./repositories/userRepository');
const { createAuthService } = require('./services/authService');
const createAuthRoutes = require('./routes/authRoutes');
const { requireAuthPage } = require('./middleware/requireAuth');

function createApp(db, options = {}) {
  const userRepository = options.userRepository || createUserRepository(db);
  const authService = options.authService || createAuthService(userRepository);

  const app = express();
  app.set('trust proxy', 1); // Render sits behind a proxy that handles HTTPS
  app.use(express.json());

  // Sessions are kept in the database (options.sessionStore), not in server
  // memory, so more server instances can be added later.
  app.use(session({
    store: options.sessionStore, // undefined = in-memory store, used by tests
    secret: options.sessionSecret || 'test-secret-not-for-production',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: 'auto', maxAge: 7 * 24 * 60 * 60 * 1000 },
  }));

  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/health', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok', database: 'connected' });
    } catch (error) {
      console.error('Health check failed:', error.message);
      res.status(503).json({ status: 'error', database: 'unavailable' });
    }
  });

  app.use('/api', createAuthRoutes(authService));

  // Private page: only served to logged-in users.
  app.get('/dashboard', requireAuthPage, (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'private', 'dashboard.html'));
  });

  return app;
}

module.exports = createApp;
