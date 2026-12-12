// Wraps a route so expected errors (AppError) become clean JSON responses
// and unexpected ones become a friendly 500 that is logged.
const { AppError } = require('../errors');

function handle(action) {
  return async (req, res) => {
    try {
      await action(req, res);
    } catch (error) {
      if (error instanceof AppError) {
        return res.status(error.status).json({ error: error.message });
      }
      console.error('Unexpected error:', error);
      res.status(500).json({ error: 'Something went wrong. Please try again.' });
    }
  };
}

module.exports = handle;
