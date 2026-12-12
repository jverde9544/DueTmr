// SERVICE LAYER (settings): the hours a student can study on each weekday.
const { AppError } = require('../errors');
const { isRankingMethod, listRankingMethods } = require('../planning/rankingStrategies');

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

// True if the runtime knows this IANA time zone name, e.g. "America/New_York".
function isTimeZone(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// Accepts any subset of the preferences. Keys that are missing stay as they are.
function validatePreferences(input) {
  const body = input && typeof input === 'object' ? input : {};
  const fields = {};
  const clean = {};

  if (body.rankingMethod !== undefined) {
    if (isRankingMethod(body.rankingMethod)) clean.rankingMethod = body.rankingMethod;
    else fields.rankingMethod = 'Choose one of the ranking methods.';
  }
  if (body.timeZone !== undefined) {
    if (isTimeZone(body.timeZone)) clean.timeZone = body.timeZone;
    else fields.timeZone = 'Unknown time zone.';
  }

  if (body.remindersOn !== undefined) {
    if (typeof body.remindersOn === 'boolean') clean.remindersOn = body.remindersOn;
    else fields.remindersOn = 'Choose on or off.';
  }

  if (Object.keys(fields).length > 0) throw new AppError('Please fix the highlighted fields.', 400, fields);
  if (Object.keys(clean).length === 0) throw new AppError('Nothing to update.', 400);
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

    async getPreferences(userId) {
      const preferences = await userRepository.getPreferences(userId);
      if (!preferences) throw new AppError('Account not found.', 404);
      return { ...preferences, rankingMethods: listRankingMethods() };
    },

    async updatePreferences(userId, input) {
      const clean = validatePreferences(input);
      const saved = await userRepository.updatePreferences(userId, clean);
      if (!saved) throw new AppError('Account not found.', 404);
      return { ...saved, rankingMethods: listRankingMethods() };
    },
  };
}

module.exports = { createSettingsService, DAYS, isTimeZone };
