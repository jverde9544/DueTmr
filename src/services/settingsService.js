// SERVICE LAYER (settings): the hours a student can study on each weekday.
const { AppError } = require('../errors');

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const MIN_HOURS = 0;
const MAX_HOURS = 12;

function validateHours(hours) {
  const message = `Enter hours from ${MIN_HOURS} to ${MAX_HOURS} (in steps of 0.5) for every day.`;
  if (!hours || typeof hours !== 'object') throw new AppError(message, 400);

  const clean = {};
  for (const day of DAYS) {
    const value = hours[day];
    const valid =
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= MIN_HOURS &&
      value <= MAX_HOURS &&
      (value * 2) % 1 === 0;
    if (!valid) throw new AppError(message, 400);
    clean[day] = value;
  }
  return clean;
}

function createSettingsService(userRepository) {
  return {
    async getHours(userId) {
      return userRepository.getStudyHours(userId);
    },

    async updateHours(userId, hours) {
      const clean = validateHours(hours);
      const saved = await userRepository.updateStudyHours(userId, clean);
      if (!saved) throw new AppError('Account not found.', 404);
      return saved;
    },
  };
}

module.exports = { createSettingsService, DAYS };
