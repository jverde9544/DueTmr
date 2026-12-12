// HTTP layer for assignments. Every route requires a logged-in user.
const express = require('express');
const handle = require('./handle');
const { requireAuth } = require('../middleware/requireAuth');

function createAssignmentRoutes(assignmentService) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', handle(async (req, res) => {
    res.json({ assignments: await assignmentService.list(req.session.userId) });
  }));

  router.post('/', handle(async (req, res) => {
    const assignment = await assignmentService.create(req.session.userId, req.body);
    res.status(201).json({ assignment });
  }));

  router.put('/:id', handle(async (req, res) => {
    const assignment = await assignmentService.update(req.session.userId, req.params.id, req.body);
    res.json({ assignment });
  }));

  router.delete('/:id', handle(async (req, res) => {
    await assignmentService.remove(req.session.userId, req.params.id);
    res.json({ ok: true });
  }));

  return router;
}

module.exports = createAssignmentRoutes;
