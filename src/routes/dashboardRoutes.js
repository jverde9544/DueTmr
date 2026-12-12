// HTTP layer for the dashboard data: ranked open work and completed work.
const express = require('express');
const handle = require('./handle');
const { requireAuth } = require('../middleware/requireAuth');

function createDashboardRoutes(dashboardService) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', handle(async (req, res) => {
    res.json(await dashboardService.get(req.session.userId));
  }));

  return router;
}

module.exports = createDashboardRoutes;
