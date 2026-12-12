// HTTP layer for the dashboard data: open and completed assignments.
const express = require('express');
const handle = require('./handle');
const { requireAuth } = require('../middleware/requireAuth');

function createDashboardRoutes(assignmentService) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', handle(async (req, res) => {
    res.json(await assignmentService.dashboard(req.session.userId));
  }));

  return router;
}

module.exports = createDashboardRoutes;
