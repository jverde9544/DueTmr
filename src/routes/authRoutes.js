// Thin HTTP layer: reads the request, calls the service, sends the response.
// No business rules live here.
const express = require('express');
const handle = require('./handle');
const { requireAuth } = require('../middleware/requireAuth');

// Gives the visitor a fresh session id after login to prevent session fixation.
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.userId = user.id;
      req.session.save((saveError) => (saveError ? reject(saveError) : resolve()));
    });
  });
}

function createAuthRoutes(authService) {
  const router = express.Router();

  router.post('/register', handle(async (req, res) => {
    const { email, password } = req.body || {};
    const user = await authService.register(email, password);
    await startSession(req, user);
    res.status(201).json({ user });
  }));

  router.post('/login', handle(async (req, res) => {
    const { email, password } = req.body || {};
    const user = await authService.login(email, password);
    await startSession(req, user);
    res.json({ user });
  }));

  router.post('/logout', (req, res) => {
    req.session.destroy(() => {
      res.clearCookie('connect.sid');
      res.json({ ok: true });
    });
  });

  router.get('/me', requireAuth, handle(async (req, res) => {
    const user = await authService.getUser(req.session.userId);
    if (!user) return res.status(401).json({ error: 'Please log in.' });
    res.json({ user });
  }));

  return router;
}

module.exports = createAuthRoutes;
