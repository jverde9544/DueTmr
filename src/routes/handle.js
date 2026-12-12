// Wraps a route so expected errors (AppError) become clean JSON responses
// and unexpected ones become a friendly 500 that is logged.
const { AppError } = require('../errors');
const logger = require('../logger');

function handle(action) {
  return async (req, res) => {
    try {
      await action(req, res);
    } catch (error) {
      if (error instanceof AppError) {
        const body = { error: error.message };
        if (error.fields) body.fields = error.fields;
        return res.status(error.status).json(body);
      }
      // Details go to the log; the student gets a plain message plus an id
      // they can quote, never a stack trace.
      logger.error('Unexpected error', { requestId: req.id, method: req.method, path: req.path, error });
      res.status(500).json({ error: 'Something went wrong. Please try again.', requestId: req.id });
    }
  };
}

module.exports = handle;
