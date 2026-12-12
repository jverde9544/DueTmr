// HTTP layer for courses. Every route requires a logged-in user.
const express = require('express');
const handle = require('./handle');
const { requireAuth } = require('../middleware/requireAuth');

function createCourseRoutes(courseService) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', handle(async (req, res) => {
    res.json({ courses: await courseService.list(req.session.userId) });
  }));

  router.post('/', handle(async (req, res) => {
    const course = await courseService.create(req.session.userId, req.body);
    res.status(201).json({ course });
  }));

  router.put('/:id', handle(async (req, res) => {
    const course = await courseService.update(req.session.userId, req.params.id, req.body);
    res.json({ course });
  }));

  router.delete('/:id', handle(async (req, res) => {
    await courseService.remove(req.session.userId, req.params.id);
    res.json({ ok: true });
  }));

  return router;
}

module.exports = createCourseRoutes;
