// Last-resort handlers (DUET-10). They run after every route has had its turn.
//
// - notFound:     nothing matched the URL.
// - errorHandler: something threw outside the routes' own handle() wrapper,
//                 for example a request body that is not valid JSON.
//
// API calls (/api/...) always get JSON. Page requests get a friendly HTML
// page. Neither ever shows a stack trace; the details go to the log instead,
// tagged with the request id that the student can quote.
const path = require('path');
const logger = require('../logger');

const PAGES = path.join(__dirname, '..', '..', 'pages');

function wantsJson(req) {
  return req.path.startsWith('/api/') || req.path.startsWith('/internal/') || !req.accepts('html');
}

function notFound(req, res) {
  if (wantsJson(req)) return res.status(404).json({ error: 'Not found.' });
  res.status(404).sendFile(path.join(PAGES, '404.html'));
}

// Express knows this is an error handler because it takes four arguments.
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  // Problems with the request itself (bad JSON, body too large) are the
  // client's fault: 4xx with a clear message, logged as a warning only.
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500;

  if (status < 500) {
    logger.warn('Bad request', { requestId: req.id, method: req.method, path: req.path, reason: error.type || error.message });
    const message = error.type === 'entity.parse.failed' ? 'The request body is not valid JSON.' : 'The request could not be processed.';
    return res.status(status).json({ error: message, requestId: req.id });
  }

  logger.error('Unexpected error', { requestId: req.id, method: req.method, path: req.path, error });
  if (res.headersSent) return next(error);
  if (wantsJson(req)) {
    return res.status(500).json({ error: 'Something went wrong. Please try again.', requestId: req.id });
  }
  res.status(500).sendFile(path.join(PAGES, '500.html'));
}

module.exports = { notFound, errorHandler };
