// HTTP layer for the weekly study hours. Requires a logged-in user.
const express = require('express');
const handle = require('./handle');
const { requireAuth } = require('../middleware/requireAuth');

function createSettingsRoutes(settingsService) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/hours', handle(async (req, res) => {
    res.json({ hours: await settingsService.getHours(req.session.userId) });
  }));

  router.put('/hours', handle(async (req, res) => {
    const hours = await settingsService.updateHours(req.session.userId, req.body && req.body.hours);
    res.json({ hours });
  }));

  return router;
}

module.exports = createSettingsRoutes;
