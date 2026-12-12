// Gives every request an id (DUET-10). It is sent back in the X-Request-Id
// header and in error responses, and written in every log line about the
// request, so a student's "it said error 3f2c..." can be found in the logs.
const crypto = require('crypto');

function requestId(req, res, next) {
  req.id = crypto.randomUUID();
  res.set('X-Request-Id', req.id);
  next();
}

module.exports = requestId;
