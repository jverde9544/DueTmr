// Errors the user should see. "status" is the HTTP status code to send.
class AppError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'AppError';
    this.status = status;
  }
}

// Set by the repository when a course name is already used by the same user.
const DUPLICATE_COURSE = 'DUPLICATE_COURSE';

module.exports = { AppError, DUPLICATE_COURSE };
