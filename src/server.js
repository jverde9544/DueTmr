require('dotenv').config();
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const createApp = require('./app');
const db = require('./db');
const initSchema = require('./db/initSchema');
const logger = require('./logger');

// Anything that slips past every handler is still logged (DUET-10).
process.on('unhandledRejection', (reason) => logger.error('Unhandled promise rejection', { error: reason }));

async function start() {
  if (!process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET is missing. Add it to .env and to Render.');
  }

  await initSchema(db);

  const app = createApp(db, {
    sessionSecret: process.env.SESSION_SECRET,
    sessionStore: new PgSession({ pool: db, createTableIfMissing: true }),
    // Protects POST /internal/reminders (DUET-8). Without it the job is off.
    cronSecret: process.env.CRON_SECRET,
    // Used for links in reminder emails. Render sets RENDER_EXTERNAL_URL.
    appUrl: process.env.APP_URL || process.env.RENDER_EXTERNAL_URL,
  });

  const port = process.env.PORT || 3000;
  app.listen(port, () => logger.info(`DueTmr running at http://localhost:${port}`));
}

start().catch((error) => {
  logger.error(`Failed to start: ${error.message}`);
  process.exit(1);
});
