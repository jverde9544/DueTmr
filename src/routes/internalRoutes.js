// Routes for scheduled jobs, not for students. They are protected by a shared
// secret (CRON_SECRET) instead of a login, because the caller is the GitHub
// Actions workflow in .github/workflows/scheduled.yml.
const crypto = require('crypto');
const express = require('express');
const handle = require('./handle');
const logger = require('../logger');

// Compares secrets in constant time so response timing does not leak how
// much of a guess was right. Hashing first makes both sides the same length.
function sameSecret(given, expected) {
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
}

function createInternalRoutes(reminderService, { cronSecret } = {}) {
  const router = express.Router();

  router.use((req, res, next) => {
    if (!cronSecret) return res.status(503).json({ error: 'Scheduled jobs are not configured.' });
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token || !sameSecret(token, cronSecret)) return res.status(401).json({ error: 'Not allowed.' });
    next();
  });

  router.post('/reminders', handle(async (req, res) => {
    const summary = await reminderService.sendDueReminders();
    logger.info('Reminder job finished', summary);
    res.json(summary);
  }));

  return router;
}

module.exports = createInternalRoutes;
