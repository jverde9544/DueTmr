// Errors the user should see. "status" is the HTTP status code to send.
// "fields" (optional) maps a form field name to its own message, so the page
// can show each message beside the right field.
class AppError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.fields = fields;
  }
}

// Set by the repository when a course name is already used by the same user.
const DUPLICATE_COURSE = 'DUPLICATE_COURSE';

module.exports = { AppError, DUPLICATE_COURSE };
