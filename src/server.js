require('dotenv').config();
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const createApp = require('./app');
const db = require('./db');
const initSchema = require('./db/initSchema');

async function start() {
  if (!process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET is missing. Add it to .env and to Render.');
  }

  await initSchema(db);

  const app = createApp(db, {
    sessionSecret: process.env.SESSION_SECRET,
    sessionStore: new PgSession({ pool: db, createTableIfMissing: true }),
  });

  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`DueTmr running at http://localhost:${port}`));
}

start().catch((error) => {
  console.error('Failed to start:', error.message);
  process.exit(1);
});
