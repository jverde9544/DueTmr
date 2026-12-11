// Blocks private routes unless the visitor is logged in.

// For API calls: answer with 401 JSON.
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  res.status(401).json({ error: 'Please log in.' });
}

// For pages: send the visitor back to the login page.
function requireAuthPage(req, res, next) {
  if (req.session && req.session.userId) return next();
  res.redirect('/');
}

module.exports = { requireAuth, requireAuthPage };
