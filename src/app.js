// Builds the Express app. Everything it needs is passed in (dependency
// injection), so tests can supply fakes instead of a real database.
const path = require('path');
const express = require('express');
const session = require('express-session');
const createUserRepository = require('./repositories/userRepository');
const { createAuthService } = require('./services/authService');
const createAuthRoutes = require('./routes/authRoutes');
const createCourseRepository = require('./repositories/courseRepository');
const { createCourseService } = require('./services/courseService');
const createCourseRoutes = require('./routes/courseRoutes');
const { createSettingsService } = require('./services/settingsService');
const createSettingsRoutes = require('./routes/settingsRoutes');
const createAssignmentRepository = require('./repositories/assignmentRepository');
const { createAssignmentService } = require('./services/assignmentService');
const createAssignmentRoutes = require('./routes/assignmentRoutes');
const { createDashboardService } = require('./services/dashboardService');
const createDashboardRoutes = require('./routes/dashboardRoutes');
const createReminderRepository = require('./repositories/reminderRepository');
const { createReminderService } = require('./services/reminderService');
const { createMailer } = require('./notifications/mailers');
const createInternalRoutes = require('./routes/internalRoutes');
const { requireAuthPage } = require('./middleware/requireAuth');
const requestId = require('./middleware/requestId');
const { notFound, errorHandler } = require('./middleware/errorHandlers');
const logger = require('./logger');

function createApp(db, options = {}) {
  const userRepository = options.userRepository || createUserRepository(db);
  const authService = options.authService || createAuthService(userRepository);
  const courseRepository = options.courseRepository || createCourseRepository(db);
  const courseService = createCourseService(courseRepository);
  const settingsService = createSettingsService(userRepository);
  const assignmentRepository = options.assignmentRepository || createAssignmentRepository(db);
  const assignmentService = createAssignmentService(assignmentRepository, { now: options.now });
  const dashboardService = createDashboardService(assignmentService, userRepository, { now: options.now });
  const reminderService = createReminderService(
    options.reminderRepository || createReminderRepository(db),
    options.mailer || createMailer(),
    { now: options.now, appUrl: options.appUrl }
  );

  const app = express();
  app.set('trust proxy', 1); // Render sits behind a proxy that handles HTTPS
  app.use(requestId);
  app.use(express.json({ limit: '20kb' })); // far more than any form here sends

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
      // commit lets the deploy workflow confirm the new version is live.
      res.json({
        status: 'ok',
        database: 'connected',
        commit: (process.env.RENDER_GIT_COMMIT || 'local').slice(0, 7),
        uptimeSeconds: Math.round(process.uptime()),
      });
    } catch (error) {
      logger.error('Health check failed', { requestId: req.id, error: error.message });
      res.status(503).json({ status: 'error', database: 'unavailable' });
    }
  });

  app.use('/api', createAuthRoutes(authService));
  app.use('/api/courses', createCourseRoutes(courseService));
  app.use('/api/settings', createSettingsRoutes(settingsService));
  app.use('/api/assignments', createAssignmentRoutes(assignmentService));
  app.use('/api/dashboard', createDashboardRoutes(dashboardService));
  app.use('/internal', createInternalRoutes(reminderService, { cronSecret: options.cronSecret }));

  // Private page: only served to logged-in users.
  app.get('/dashboard', requireAuthPage, (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'private', 'dashboard.html'));
  });

  app.get('/setup', requireAuthPage, (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'private', 'setup.html'));
  });

  app.get('/assignments', requireAuthPage, (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'private', 'assignments.html'));
  });

  // Must come last: anything not handled above ends up here (DUET-10).
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
